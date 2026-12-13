import re

from .common import *

PLAYER_EDIT_FIELDS = (
    "tier",
    "stars",
    "win_streak",
    "lose_streak",
    "play_streak",
    "off_streak",
)
PLAYER_STREAK_FIELDS = PLAYER_EDIT_FIELDS[2:]
# Special looks an Admin can give a player ("" = normal).
PLAYER_STYLES = ("", "diamond", "mythic", "rusty", "cursed")
# Looks an Admin makes (data["custom_looks"]). Colours are #rrggbb only, so
# they can go into the page's CSS as they are.
MAX_CUSTOM_LOOKS = 50
MAX_LOOK_LABEL_LENGTH = 24
LOOK_GLOWS = ("none", "soft", "strong")
LOOK_EFFECTS = ("none", "holo", "twinkle", "glitch")
HEX_COLOR = re.compile(r"^#[0-9a-fA-F]{6}$")


def is_known_look(style):
    """A built-in look key, a custom look id, or "" (no look)."""
    return style in PLAYER_STYLES or any(
        look["id"] == style for look in data.get("custom_looks", [])
    )


def normalize_custom_look(raw):
    """Return a clean look (without id) from the request, or raise ValueError."""
    if not isinstance(raw, dict):
        raise ValueError("Look must be a JSON object.")
    label = raw.get("label")
    if not isinstance(label, str) or not label.strip():
        raise ValueError("Give the look a name.")
    label = " ".join(label.split())
    if len(label) > MAX_LOOK_LABEL_LENGTH:
        raise ValueError(f"Look name: at most {MAX_LOOK_LABEL_LENGTH} characters.")
    icon = raw.get("icon", "")
    if not valid_player_icon(icon):
        raise ValueError("Look icon must be one emoji.")
    colors = raw.get("colors")
    if (
        not isinstance(colors, list) or not 1 <= len(colors) <= 3
        or not all(isinstance(color, str) and HEX_COLOR.match(color) for color in colors)
    ):
        raise ValueError("Background: 1 to 3 colours like #aabbcc.")
    for field in ("border", "text"):
        if not isinstance(raw.get(field), str) or not HEX_COLOR.match(raw[field]):
            raise ValueError(f"{field.title()} colour must look like #aabbcc.")
    if raw.get("glow") not in LOOK_GLOWS:
        raise ValueError("Unknown glow.")
    if raw.get("effect") not in LOOK_EFFECTS:
        raise ValueError("Unknown effect.")
    return {
        "label": label,
        "icon": icon,
        "colors": [color.lower() for color in colors],
        "border": raw["border"].lower(),
        "text": raw["text"].lower(),
        "glow": raw["glow"],
        "effect": raw["effect"],
    }


# A player icon is one emoji (possibly a ZWJ/flag/keycap sequence).
MAX_PLAYER_ICON_LENGTH = 16


def valid_player_icon(icon):
    """True for "" (no icon) or a short emoji-like string without markup."""
    if not isinstance(icon, str):
        return False
    if icon == "":
        return True
    return (
        len(icon) <= MAX_PLAYER_ICON_LENGTH
        and not any(char.isspace() or char in "<>&\"'`" or ord(char) < 0x20 for char in icon)
        and any(ord(char) > 0x7F for char in icon)
    )


def player_edit_state(player, body):
    """Validate an edit of one player; missing fields keep the current value."""
    tier, stars = normalize_manual_edit(
        body.get("tier", player["tier"]),
        body.get("stars", player["stars"]),
    )
    state = {"tier": tier, "stars": stars}

    for field in PLAYER_STREAK_FIELDS:
        value = body.get(field, player.get(field, 0))
        if (
            not isinstance(value, int)
            or isinstance(value, bool)
            or value < 0
            or value > 100000
        ):
            raise ValueError(f"{field} must be an integer between 0 and 100000.")
        state[field] = value

    if state["win_streak"] > 0 and state["lose_streak"] > 0:
        raise ValueError(
            "A player on a win streak cannot have a lose streak "
            "(set one of them to 0)."
        )
    return state


def next_player_edit_batch():
    """A new id that groups the edits of one save, so Undo reverts them together."""
    return max(
        [edit.get("batch", 0) for edit in data["manual_ranking_edits"]
         if isinstance(edit.get("batch"), int)],
        default=0,
    ) + 1


def apply_player_edit(name, player, new_state, batch):
    """Set the player's state and record it as a manual edit (kept on rebuild)."""
    previous = {field: player.get(field, 0) for field in PLAYER_EDIT_FIELDS}
    player.update(new_state)
    after_match_id = max(
        [record["id"] for record in data["match_records"]]
        + [edit["after_match_id"] for edit in data["manual_ranking_edits"]],
        default=0,
    )
    data["manual_ranking_edits"].append({
        "after_match_id": after_match_id,
        "player": name,
        "state": {field: player.get(field, 0) for field in PLAYER_EDIT_FIELDS},
        "previous": previous,
        "batch": batch,
        "edited_at": datetime.now().isoformat(timespec="seconds"),
    })


class PlayerRoutes:
    def handle_add_player(self, body):
        admin = self.require_roles("Admin")

        if admin is None:
            return

        name = body.get("name")
        tier = body.get("tier", 5)
        stars = body.get("stars", 0)

        if not isinstance(name, str) or not name.strip():
            self.send_error_json(
                HTTPStatus.BAD_REQUEST, "Player name is required."
            )
            return

        name = name.strip()

        with DATA_LOCK:
            if name in data["players"]:
                self.send_error_json(
                    HTTPStatus.CONFLICT, "Player already exists."
                )
                return

            try:
                tier, stars = normalize_manual_edit(tier, stars)
            except ValueError as exc:
                self.send_error_json(HTTPStatus.BAD_REQUEST, str(exc))
                return

            data["initial_players"][name] = {
                "tier": tier,
                "stars": stars,
            }

            data["players"][name] = {
                "tier": tier,
                "stars": stars,
                "win_streak": 0,
                "lose_streak": 0,
                "play_streak": 0,
                "off_streak": 0,
            }
            data["deleted_players"] = [
                deleted_name
                for deleted_name in data["deleted_players"]
                if deleted_name != name
            ]

            save_data()

        self.send_json(
            HTTPStatus.CREATED,
            {"message": "Player added successfully."},
        )


    def handle_import_players(self, body):
        """Add players from an export file. Existing names are skipped."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        items = body.get("players")
        if not isinstance(items, list) or not items or len(items) > 500:
            self.send_error_json(
                HTTPStatus.BAD_REQUEST,
                "Provide between 1 and 500 players to import.",
            )
            return

        parsed = []
        seen = set()
        for index, item in enumerate(items, start=1):
            name = item.get("name") if isinstance(item, dict) else None
            if (
                not isinstance(name, str)
                or not name.strip()
                or len(name.strip()) > 80
            ):
                self.send_error_json(
                    HTTPStatus.BAD_REQUEST,
                    f"Player {index} has an invalid name.",
                )
                return

            name = name.strip()
            if name in seen:
                self.send_error_json(
                    HTTPStatus.BAD_REQUEST,
                    f"The file contains a duplicate player: {name}.",
                )
                return
            seen.add(name)

            try:
                tier, stars = normalize_manual_edit(
                    item.get("tier", 5), item.get("stars", 0)
                )
            except ValueError as exc:
                self.send_error_json(
                    HTTPStatus.BAD_REQUEST, f"Player {name}: {exc}"
                )
                return
            parsed.append((name, tier, stars))

        with DATA_LOCK:
            added = 0
            skipped = 0
            updated = 0
            overwrite = body.get("overwrite") is True
            for name, tier, stars in parsed:
                if name in data["players"]:
                    if not overwrite:
                        skipped += 1
                        continue

                    player = data["players"][name]
                    player["tier"] = tier
                    player["stars"] = stars
                    after_match_id = max(
                        [record["id"] for record in data["match_records"]]
                        + [
                            edit["after_match_id"]
                            for edit in data["manual_ranking_edits"]
                        ],
                        default=0,
                    )
                    data["manual_ranking_edits"].append({
                        "after_match_id": after_match_id,
                        "player": name,
                        "state": {
                            field: player.get(field, 0)
                            for field in (
                                "tier",
                                "stars",
                                "win_streak",
                                "lose_streak",
                                "play_streak",
                                "off_streak",
                            )
                        },
                    })
                    updated += 1
                    continue

                data["initial_players"][name] = {"tier": tier, "stars": stars}
                data["players"][name] = {
                    "tier": tier,
                    "stars": stars,
                    "win_streak": 0,
                    "lose_streak": 0,
                    "play_streak": 0,
                    "off_streak": 0,
                }
                data["deleted_players"] = [
                    deleted_name
                    for deleted_name in data["deleted_players"]
                    if deleted_name != name
                ]
                added += 1

            if added or updated:
                save_data()

        self.send_json(
            HTTPStatus.OK,
            {
                "message": (
                    f"Imported {added} new player(s); "
                    f"{updated} overwritten; {skipped} existing skipped."
                ),
                "added": added,
                "updated": updated,
                "skipped": skipped,
            },
        )


    def handle_delete_player(self, body):
        """Remove a player from the active roster without changing history or logs."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        name = body.get("name")
        if not isinstance(name, str) or not name.strip():
            self.send_error_json(
                HTTPStatus.BAD_REQUEST, "Player name is required."
            )
            return

        name = name.strip()
        if body.get("confirm") is not True:
            self.send_error_json(
                HTTPStatus.BAD_REQUEST,
                "Set confirm to true to delete this player.",
            )
            return

        with DATA_LOCK:
            if name not in data["players"]:
                self.send_error_json(
                    HTTPStatus.NOT_FOUND, "Player not found."
                )
                return

            del data["players"][name]
            if name not in data["deleted_players"]:
                data["deleted_players"].append(name)
            prune_deleted_players(data)
            save_data()

        self.send_json(
            HTTPStatus.OK,
            {
                "message": (
                    f"Player {name} removed from the active roster. "
                    "Match history and logs were unchanged."
                ),
                "name": name,
            },
        )


    def handle_delete_players(self, body):
        """Remove multiple players without changing history or logs."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        names = body.get("names")
        if (
            not isinstance(names, list)
            or not names
            or any(not isinstance(name, str) or not name.strip() for name in names)
        ):
            self.send_error_json(
                HTTPStatus.BAD_REQUEST,
                "A non-empty list of player names is required.",
            )
            return

        names = list(dict.fromkeys(name.strip() for name in names))
        if body.get("confirm") is not True:
            self.send_error_json(
                HTTPStatus.BAD_REQUEST,
                "Set confirm to true to delete these players.",
            )
            return

        with DATA_LOCK:
            missing_names = [
                name for name in names if name not in data["players"]
            ]
            if missing_names:
                self.send_error_json(
                    HTTPStatus.NOT_FOUND,
                    "Player(s) not found: " + ", ".join(missing_names),
                )
                return

            for name in names:
                del data["players"][name]
                if name not in data["deleted_players"]:
                    data["deleted_players"].append(name)
            prune_deleted_players(data)
            save_data()

        self.send_json(
            HTTPStatus.OK,
            {
                "message": (
                    f"{len(names)} player(s) removed from the active roster. "
                    "Match history and logs were unchanged."
                ),
                "names": names,
            },
        )


    def handle_edit_player(self, name, body):
        """Edit current player state without rewriting match history."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        with DATA_LOCK:
            player = data["players"].get(name)

            if player is None:
                self.send_error_json(
                    HTTPStatus.NOT_FOUND, "Player not found."
                )
                return

            try:
                new_state = player_edit_state(player, body)
            except ValueError as exc:
                self.send_error_json(HTTPStatus.BAD_REQUEST, str(exc))
                return

            apply_player_edit(name, player, new_state, next_player_edit_batch())
            save_data()

            updated_player = {
                "name": name,
                "tier": player["tier"],
                "stars": player["stars"],
                "win_streak": player["win_streak"],
                "lose_streak": player.get("lose_streak", 0),
                "play_streak": player["play_streak"],
                "off_streak": player["off_streak"],
            }

        self.send_json(
            HTTPStatus.OK,
            {
                "message": "Player state updated successfully.",
                "player": updated_player,
            },
        )

    def handle_edit_players(self, body):
        """Edit several players at once: all edits are checked, then saved together."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        edits = body.get("players")
        if (
            not isinstance(edits, list)
            or not edits
            or any(not isinstance(edit, dict) for edit in edits)
        ):
            self.send_error_json(
                HTTPStatus.BAD_REQUEST,
                "A non-empty list of player edits is required.",
            )
            return

        with DATA_LOCK:
            planned = []
            seen = set()
            for edit in edits:
                name = edit.get("name")
                if not isinstance(name, str) or name not in data["players"]:
                    self.send_error_json(
                        HTTPStatus.NOT_FOUND, f"Player not found: {name}"
                    )
                    return
                if name in seen:
                    self.send_error_json(
                        HTTPStatus.BAD_REQUEST, f"Player listed twice: {name}"
                    )
                    return
                seen.add(name)
                try:
                    planned.append((name, player_edit_state(data["players"][name], edit)))
                except ValueError as exc:
                    self.send_error_json(HTTPStatus.BAD_REQUEST, f"{name}: {exc}")
                    return

            batch = next_player_edit_batch()
            for name, new_state in planned:
                apply_player_edit(name, data["players"][name], new_state, batch)
            save_data()

        self.send_json(
            HTTPStatus.OK,
            {
                "message": f"{len(planned)} player(s) updated.",
                "names": [name for name, _ in planned],
            },
        )

    def handle_undo_player_edit(self, body):
        """Undo the most recent save of player edits (single or bulk)."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        with DATA_LOCK:
            batch = last_player_edit_batch()
            problem = last_player_edit_undo_problem(batch)
            if problem:
                self.send_error_json(HTTPStatus.CONFLICT, problem)
                return

            # Restore in reverse order, so a player edited twice in one batch
            # ends at the state before the first edit.
            for edit in reversed(batch):
                data["players"][edit["player"]].update(copy.deepcopy(edit["previous"]))
            del data["manual_ranking_edits"][-len(batch):]
            save_data()
            names = list(dict.fromkeys(edit["player"] for edit in batch))

        self.send_json(
            HTTPStatus.OK,
            {
                "message": f"Undid the last edit of {len(names)} player(s).",
                "names": names,
            },
        )

    def handle_rename_player(self, body):
        """Rename a player everywhere: ranking, source matches, manual edits and logs."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        old_name = body.get("old_name")
        new_name = body.get("new_name")
        if not isinstance(old_name, str) or not isinstance(new_name, str):
            self.send_error_json(HTTPStatus.BAD_REQUEST, "old_name and new_name are required.")
            return
        new_name = new_name.strip()
        if not new_name:
            self.send_error_json(HTTPStatus.BAD_REQUEST, "The new name cannot be empty.")
            return
        if len(new_name) > 60:
            self.send_error_json(HTTPStatus.BAD_REQUEST, "The new name is too long (60 characters at most).")
            return

        with DATA_LOCK:
            if old_name not in data["players"]:
                self.send_error_json(HTTPStatus.NOT_FOUND, "Player not found.")
                return
            if new_name == old_name:
                self.send_json(HTTPStatus.OK, {"message": "Name unchanged.", "name": new_name})
                return
            taken = (
                new_name in data["players"]
                or new_name in data["initial_players"]
                or new_name in data["deleted_players"]
            )
            if taken:
                self.send_error_json(
                    HTTPStatus.CONFLICT,
                    f'The name "{new_name}" is already used by another (or a removed) player.',
                )
                return

            def renamed(mapping):
                # Keep the original order of the keys.
                return {
                    (new_name if key == old_name else key): value
                    for key, value in mapping.items()
                }

            data["players"] = renamed(data["players"])
            if old_name in data.get("player_styles", {}):
                data["player_styles"][new_name] = data["player_styles"].pop(old_name)
            if old_name in data.get("player_icons", {}):
                data["player_icons"][new_name] = data["player_icons"].pop(old_name)
            data["initial_players"] = renamed(data["initial_players"])
            for record in data["match_records"]:
                for result in record.get("results", []):
                    result["members"] = [
                        new_name if member == old_name else member
                        for member in result.get("members", [])
                    ]
            for edit in data["manual_ranking_edits"]:
                if edit.get("player") == old_name:
                    edit["player"] = new_name
            for log in data["match_logs"]:
                for event in log.get("events", []):
                    if isinstance(event, dict) and event.get("player") == old_name:
                        event["player"] = new_name
            refresh_history()
            save_data()

        self.send_json(
            HTTPStatus.OK,
            {
                "message": f'Renamed "{old_name}" to "{new_name}".',
                "old_name": old_name,
                "name": new_name,
            },
        )

    def handle_import_ranking(self, body):
        """
        Set the ranking from a ranking export file. Existing players get the
        file's tier, stars and streaks as one batch of manual edits (so
        "Undo last edit" reverts it); names not in the ranking are added.
        Players missing from the file are left unchanged.
        """
        admin = self.require_roles("Admin")

        if admin is None:
            return

        items = body.get("players")
        if not isinstance(items, list) or not items or len(items) > 500:
            self.send_error_json(
                HTTPStatus.BAD_REQUEST,
                "Provide between 1 and 500 players to import.",
            )
            return

        with DATA_LOCK:
            planned = []
            seen = set()
            for index, item in enumerate(items, start=1):
                name = item.get("name") if isinstance(item, dict) else None
                if not isinstance(name, str) or not name.strip() or len(name.strip()) > 60:
                    self.send_error_json(
                        HTTPStatus.BAD_REQUEST, f"Player {index} has an invalid name."
                    )
                    return
                name = name.strip()
                if name in seen:
                    self.send_error_json(
                        HTTPStatus.BAD_REQUEST,
                        f"The file contains a duplicate player: {name}.",
                    )
                    return
                seen.add(name)

                current = data["players"].get(name)
                base = current or create_player_state({name: {"tier": 5, "stars": 0}})[name]
                try:
                    new_state = player_edit_state(base, item)
                except ValueError as exc:
                    self.send_error_json(HTTPStatus.BAD_REQUEST, f"{name}: {exc}")
                    return

                style = item.get("style")
                # A custom look made on another server is not here: leave the look as it is.
                if isinstance(style, str) and style.startswith("c-") and not is_known_look(style):
                    style = None
                if style is not None and (not isinstance(style, str) or not is_known_look(style)):
                    self.send_error_json(
                        HTTPStatus.BAD_REQUEST, f"{name}: unknown look \"{style}\"."
                    )
                    return
                icon = item.get("icon")
                if icon is not None and not valid_player_icon(icon):
                    self.send_error_json(
                        HTTPStatus.BAD_REQUEST, f"{name}: invalid icon."
                    )
                    return
                planned.append((name, current is None, new_state, style, icon))

            batch = next_player_edit_batch()
            styles = data.setdefault("player_styles", {})
            icons = data.setdefault("player_icons", {})
            added = 0
            for name, is_new, new_state, style, icon in planned:
                if is_new:
                    data["initial_players"][name] = {
                        "tier": new_state["tier"],
                        "stars": new_state["stars"],
                    }
                    data["players"][name] = create_player_state(
                        {name: data["initial_players"][name]}
                    )[name]
                    data["deleted_players"] = [
                        deleted_name
                        for deleted_name in data["deleted_players"]
                        if deleted_name != name
                    ]
                    added += 1
                # Also for new players, so their streaks survive a ranking rebuild.
                apply_player_edit(name, data["players"][name], new_state, batch)
                if style is not None:
                    if style:
                        styles[name] = style
                    else:
                        styles.pop(name, None)
                if icon is not None:
                    if icon:
                        icons[name] = icon
                    else:
                        icons.pop(name, None)
            save_data()

        updated = len(planned) - added
        self.send_json(
            HTTPStatus.OK,
            {
                "message": (
                    f"Ranking imported: {updated} player(s) updated, "
                    f"{added} added."
                ),
                "added": added,
                "updated": updated,
            },
        )

    def handle_player_style(self, body):
        """Set a player's special look (display only; ranking is unchanged)."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        name = body.get("name")
        style = body.get("style", "")
        if style is None:
            style = ""
        if not isinstance(name, str) or not isinstance(style, str) or not is_known_look(style):
            self.send_error_json(HTTPStatus.BAD_REQUEST, "Unknown player or style.")
            return

        with DATA_LOCK:
            if name not in data["players"]:
                self.send_error_json(HTTPStatus.NOT_FOUND, "Player not found.")
                return
            styles = data.setdefault("player_styles", {})
            if style:
                styles[name] = style
            else:
                styles.pop(name, None)
            save_data()

        self.send_json(HTTPStatus.OK, {"message": "Player style saved.", "name": name, "style": style})

    def handle_player_icon(self, body):
        """Set a player's own emoji icon ("" goes back to the look's icon)."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        name = body.get("name") if isinstance(body, dict) else None
        icon = body.get("icon", "") if isinstance(body, dict) else None
        if icon is None:
            icon = ""
        if not isinstance(name, str) or not valid_player_icon(icon):
            self.send_error_json(HTTPStatus.BAD_REQUEST, "Unknown player or invalid icon.")
            return

        with DATA_LOCK:
            if name not in data["players"]:
                self.send_error_json(HTTPStatus.NOT_FOUND, "Player not found.")
                return
            icons = data.setdefault("player_icons", {})
            if icon:
                icons[name] = icon
            else:
                icons.pop(name, None)
            save_data()

        self.send_json(HTTPStatus.OK, {"message": "Player icon saved.", "name": name, "icon": icon})

    def handle_save_look(self, body):
        """Create a custom look, or change one (body.id); built-in looks are fixed."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        look_id = body.get("id") if isinstance(body, dict) else None
        try:
            look = normalize_custom_look(body.get("look") if isinstance(body, dict) else None)
        except ValueError as exc:
            self.send_error_json(HTTPStatus.BAD_REQUEST, str(exc))
            return

        with DATA_LOCK:
            looks = data.setdefault("custom_looks", [])
            if look_id is None:
                if len(looks) >= MAX_CUSTOM_LOOKS:
                    self.send_error_json(
                        HTTPStatus.BAD_REQUEST, f"At most {MAX_CUSTOM_LOOKS} custom looks."
                    )
                    return
                look_id = "c-" + secrets.token_hex(4)
                while any(item["id"] == look_id for item in looks):
                    look_id = "c-" + secrets.token_hex(4)
                looks.append({"id": look_id, **look})
            else:
                target = next((item for item in looks if item["id"] == look_id), None)
                if target is None:
                    self.send_error_json(HTTPStatus.NOT_FOUND, "Look not found.")
                    return
                target.update(look)
            save_data()
            saved = copy.deepcopy(looks)

        self.send_json(HTTPStatus.OK, {"message": "Look saved.", "id": look_id, "custom_looks": saved})

    def handle_delete_look(self, body):
        """Delete a custom look; players who had it go back to no look."""
        admin = self.require_roles("Admin")

        if admin is None:
            return

        look_id = body.get("id") if isinstance(body, dict) else None
        with DATA_LOCK:
            looks = data.setdefault("custom_looks", [])
            if not any(item["id"] == look_id for item in looks):
                self.send_error_json(HTTPStatus.NOT_FOUND, "Look not found.")
                return
            data["custom_looks"] = [item for item in looks if item["id"] != look_id]
            styles = data.setdefault("player_styles", {})
            cleared = [name for name, style in styles.items() if style == look_id]
            for name in cleared:
                del styles[name]
            save_data()
            saved = copy.deepcopy(data["custom_looks"])

        self.send_json(HTTPStatus.OK, {
            "message": "Look deleted.", "custom_looks": saved, "cleared_players": cleared,
        })

