import copy
import threading
from datetime import datetime

from ..config import (
    DEFAULT_STREAK_RULES, MATCH_LOSING_RANKS, MATCH_STAR_CHANGES,
    MAX_MATCH_LOGS, TIER_POINTS,
)
from ..auth.service import (
    bootstrap_required,
    get_current_user,
    public_user,
)
from ..storage.repository import (
    DATA_LOCK, create_player_state, data, drink_shop, is_plain_int,
    normalize_streak_rules, prune_deleted_players, save_data,
)

def transition_stars(player, delta):
    """
    Apply star changes and Tier transitions immediately.

    Tier 1 is the highest Tier.
    Tier 5 is the lowest Tier.
    Promotion resets stars to zero after four stars.
    Demotion resets stars to three after dropping below zero.
    """
    tier = player["tier"]
    stars = player["stars"]

    if delta > 0:
        for _ in range(delta):
            if tier == 1:
                stars = min(10, stars + 1)
                continue

            stars += 1

            if stars >= 4:
                tier -= 1
                stars = 0

    elif delta < 0:
        for _ in range(abs(delta)):
            if tier == 5:
                stars = max(0, stars - 1)
                continue

            stars -= 1

            if stars < 0:
                tier += 1
                stars = 3

    player["tier"] = tier
    player["stars"] = stars


def normalize_manual_edit(tier, stars):
    """Validate and normalize a direct Admin ranking edit."""
    if not isinstance(tier, int) or isinstance(tier, bool):
        raise ValueError("Tier must be an integer.")

    if not isinstance(stars, int) or isinstance(stars, bool):
        raise ValueError("Stars must be an integer.")

    if tier not in TIER_POINTS:
        raise ValueError("Tier must be between 1 and 5.")

    if stars < 0 or stars > 10:
        raise ValueError("Stars must be between 0 and 10.")

    while tier > 1 and stars >= 4:
        tier -= 1
        stars -= 4

    return tier, stars


def parse_match_date(value):
    if not isinstance(value, str):
        raise ValueError("Match date must be a string.")

    for date_format in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(
                value, date_format
            ).date().isoformat()
        except ValueError:
            continue

    raise ValueError(
        "Use YYYY-MM-DD or DD/MM/YYYY for the match date."
    )


# Which streaks a match counts toward. A streak that is not counted is left
# unchanged by that match (no increase, no reset, no reward or penalty).
# Records saved before this existed count every streak.
MATCH_STREAK_KEYS = ("win", "lose", "play", "off")


def match_streak_flags(record):
    flags = record.get("streaks") if isinstance(record, dict) else None
    flags = flags if isinstance(flags, dict) else {}
    return {key: flags.get(key, True) is not False for key in MATCH_STREAK_KEYS}


def match_streak_rules(record):
    """Streak rules a match was saved with; older records use the defaults."""
    try:
        return normalize_streak_rules(record.get("streak_rules"))
    except (AttributeError, ValueError):
        return copy.deepcopy(DEFAULT_STREAK_RULES)


# Same wording as before the rules could be changed, e.g.
# "Won 3 consecutive matches: +1 star".
STREAK_REASON_TEXT = {
    "win": "Won {n} consecutive {matches}",
    "lose": "Lost {n} consecutive {matches}",
    "play": "Played {n} consecutive {matches}",
    "off": "Absent for {n} consecutive {matches}",
}

# Log categories kept from before the rules could be changed.
STREAK_CATEGORIES = {
    ("win", True): ("win_streak_reward", "Win streak reward"),
    ("win", False): ("win_streak_penalty", "Win streak penalty"),
    ("lose", True): ("lose_streak_reward", "Lose streak reward"),
    ("lose", False): ("lose_streak_penalty", "Lose streak penalty"),
    ("play", True): ("attendance_reward", "Attendance reward"),
    ("play", False): ("attendance_penalty", "Attendance penalty"),
    ("off", True): ("attendance_reward", "Attendance reward"),
    ("off", False): ("attendance_penalty", "Attendance penalty"),
}


def streak_reason(key, rule):
    stars = rule["stars"]
    unit = "star" if abs(stars) == 1 else "stars"
    sign = "+" if stars > 0 else "-"
    return (
        STREAK_REASON_TEXT[key].format(
            n=rule["matches"],
            matches="match" if rule["matches"] == 1 else "matches",
        )
        + f": {sign}{abs(stars)} {unit}"
    )


def validate_match_record(body):
    if not isinstance(body, dict):
        raise ValueError("Match data must be a JSON object.")

    match_date = parse_match_date(body.get("date"))
    team_count = body.get("team_count")
    results = body.get("results")

    if (
        not isinstance(team_count, int)
        or isinstance(team_count, bool)
        or team_count not in MATCH_STAR_CHANGES
    ):
        raise ValueError("Team count must be 2, 3, or 4.")

    if not isinstance(results, list) or len(results) != team_count:
        raise ValueError(
            "The number of result entries must match team count."
        )

    seen_ranks = set()
    seen_players = set()
    normalized_results = []

    for result in results:
        if not isinstance(result, dict):
            raise ValueError("Each result must be a JSON object.")

        rank = result.get("rank")
        members = result.get("members")

        if (
            not isinstance(rank, int)
            or isinstance(rank, bool)
            or rank < 1
            or rank > team_count
        ):
            raise ValueError("Rank is outside the allowed range.")

        if rank in seen_ranks:
            raise ValueError("Tied ranks are not supported.")

        if not isinstance(members, list) or not members:
            raise ValueError(
                "Each result must contain at least one player."
            )

        normalized_members = []

        for member in members:
            if not isinstance(member, str) or not member.strip():
                raise ValueError(
                    "Player names must be non-empty strings."
                )

            name = member.strip()

            if name not in data["players"]:
                raise ValueError(f"Unknown player: {name}")

            if name in seen_players:
                raise ValueError(
                    "A player cannot appear more than once per match."
                )

            seen_players.add(name)
            normalized_members.append(name)

        seen_ranks.add(rank)
        normalized_results.append({
            "rank": rank,
            "members": normalized_members,
        })

    if seen_ranks != set(range(1, team_count + 1)):
        raise ValueError(
            "Every rank must be provided exactly once."
        )

    normalized_results.sort(key=lambda item: item["rank"])

    streaks = body.get("streaks", {})
    if not isinstance(streaks, dict) or any(
        not isinstance(streaks.get(key, True), bool) for key in MATCH_STREAK_KEYS
    ):
        raise ValueError("Streak options must be true or false.")

    return {
        "date": match_date,
        "team_count": team_count,
        "results": normalized_results,
        "streaks": {key: streaks.get(key, True) for key in MATCH_STREAK_KEYS},
        # Later rule changes must not change what this match did.
        "streak_rules": copy.deepcopy(data["streak_rules"]),
    }


def ranking_snapshot(player):
    """Return only the ranking fields needed for a log."""
    return {
        "tier": player["tier"],
        "stars": player["stars"],
    }


def describe_ranking_change(before, after):
    """Build a readable description of a player's ranking change."""
    before_text = f"Tier {before['tier']}, {before['stars']} stars"
    after_text = f"Tier {after['tier']}, {after['stars']} stars"

    if after["tier"] < before["tier"]:
        change_type = "promotion"
        description = f"Promoted: {before_text} → {after_text}"
    elif after["tier"] > before["tier"]:
        change_type = "demotion"
        description = f"Demoted: {before_text} → {after_text}"
    elif after["stars"] > before["stars"]:
        change_type = "star_up"
        description = (
            f"Stars increased: {before_text} → {after_text}"
        )
    elif after["stars"] < before["stars"]:
        change_type = "star_down"
        description = (
            f"Stars decreased: {before_text} → {after_text}"
        )
    else:
        change_type = "unchanged"
        description = f"Unchanged: {after_text}"

    return {
        "type": change_type,
        "before": copy.deepcopy(before),
        "after": copy.deepcopy(after),
        "description": description,
    }


def apply_match_record(players, record, log_events=None):
    """Apply match results and streak rewards or penalties."""
    if log_events is None:
        log_events = []

    team_count = record["team_count"]
    result_changes = MATCH_STAR_CHANGES[team_count]
    rank_by_player = {}

    for result in record["results"]:
        for name in result["members"]:
            rank_by_player[name] = result["rank"]

    # Snapshot before applying match-result stars.
    before_results = {
        name: ranking_snapshot(player)
        for name, player in players.items()
    }

    # Apply match results first.
    for name, rank in rank_by_player.items():
        transition_stars(players[name], result_changes[rank])

    # Log star changes caused directly by match results.
    for name, rank in rank_by_player.items():
        before = before_results[name]
        after = ranking_snapshot(players[name])

        if before != after:
            change = describe_ranking_change(before, after)
            log_events.append({
                "player": name,
                "category": "match_result",
                "rank": rank,
                **change,
            })

    # Track streak rewards and penalties separately.
    streak_triggers = {}
    counts = match_streak_flags(record)
    rules = match_streak_rules(record)

    def reached(key, value, repeat):
        rule = rules[key]
        if not (counts[key] and rule["enabled"]):
            return False
        # Repeating streaks (play, off) keep counting and give their stars at
        # every multiple of the count: 3, 6, 9... for a count of 3.
        if repeat:
            return value > 0 and value % rule["matches"] == 0
        return value == rule["matches"]

    for name, player in players.items():
        rank = rank_by_player.get(name)
        triggered = []

        if rank is None:
            # Missing a match keeps the lose streak; only a win ends it.
            if counts["win"]:
                player["win_streak"] = 0
            if counts["play"]:
                player["play_streak"] = 0

            if counts["off"]:
                player["off_streak"] += 1

                if reached("off", player["off_streak"], True):
                    triggered.append("off")

        else:
            if counts["off"]:
                player["off_streak"] = 0
            if counts["play"]:
                player["play_streak"] += 1

            # Rank 1 is a win: win streak +1, lose streak back to 0.
            # A losing rank: lose streak +1, win streak back to 0.
            # Any other rank leaves both streaks as they are.
            won = rank == 1
            lost = rank in MATCH_LOSING_RANKS[team_count]
            if counts["win"]:
                if won:
                    player["win_streak"] += 1
                elif lost:
                    player["win_streak"] = 0

            if counts["lose"]:
                if lost:
                    player["lose_streak"] = player.get("lose_streak", 0) + 1
                elif won:
                    player["lose_streak"] = 0

            # Win and lose streaks keep counting after they give stars once.
            # Only the match that adds to a streak can give its stars, not a
            # rank that leaves the streak sitting at the count.
            if won and reached("win", player["win_streak"], False):
                triggered.append("win")
            if lost and reached("lose", player.get("lose_streak", 0), False):
                triggered.append("lose")

            if reached("play", player["play_streak"], True):
                triggered.append("play")

        if triggered:
            streak_triggers[name] = triggered

    # Snapshot after match results but before streak adjustments.
    before_streaks = {
        name: ranking_snapshot(player)
        for name, player in players.items()
    }

    # Apply streak changes after match results.
    for name, triggered in streak_triggers.items():
        adjustment = sum(rules[key]["stars"] for key in triggered)
        if not adjustment:
            continue

        transition_stars(players[name], adjustment)

        before = before_streaks[name]
        after = ranking_snapshot(players[name])

        change = describe_ranking_change(before, after)

        # Name the event after the first streak pulling the same way as the total.
        main_key = next(
            key for key in triggered
            if (rules[key]["stars"] > 0) == (adjustment > 0)
        )
        category, label = STREAK_CATEGORIES[(main_key, adjustment > 0)]

        log_events.append({
            "player": name,
            "category": category,
            "adjustment": adjustment,
            "reason": "; ".join(
                streak_reason(key, rules[key]) for key in triggered
            ),
            "label": label,
            **change,
        })


def make_history_entry(record):
    """Build one display-only history entry from a source record."""
    return {
        "id": record["id"],
        "date": record["date"],
        "team_count": record["team_count"],
        "results": copy.deepcopy(record["results"]),
        "streaks": match_streak_flags(record),
        "participants": sorted(
            name
            for result in record["results"]
            for name in result["members"]
        ),
    }


def refresh_history():
    """Rebuild the displayed history from source records."""
    hidden_ids = set(data["hidden_match_ids"])

    ordered_records = sorted(
        data["match_records"],
        key=lambda record: (record["date"], record["id"]),
    )

    data["match_history"] = [
        make_history_entry(record)
        for record in ordered_records
        if record["id"] not in hidden_ids
    ]


def build_log_entry(record, events):
    """Build one match log containing all ranking and streak changes."""
    return {
        "match_id": record["id"],
        "date": record["date"],
        "created_at": datetime.now().astimezone().isoformat(
            timespec="seconds"
        ),
        "team_count": record["team_count"],
        "events": copy.deepcopy(events),
    }


def append_match_log(record, events):
    """Save one match log and keep only the newest entries."""
    data["match_logs"].append(build_log_entry(record, events))
    data["match_logs"] = data["match_logs"][-MAX_MATCH_LOGS:]


def rebuild_ranking():
    """
    Recalculate ranking from initial players, matches, and manual edits.

    Raises ValueError, without changing any data, if a record
    references a player who no longer exists.
    """
    deleted_players = set(data["deleted_players"])
    active_initial_players = {
        name: values
        for name, values in data["initial_players"].items()
        if name not in deleted_players
    }
    players = create_player_state(active_initial_players)

    ordered_records = sorted(
        data["match_records"],
        key=lambda record: (record["date"], record["id"]),
    )

    for record in ordered_records:
        unknown = sorted(
            {
                name
                for result in record["results"]
                for name in result["members"]
            }
            - set(players)
            - deleted_players
        )

        if unknown:
            raise ValueError(
                f"Match #{record['id']} references unknown player(s): "
                + ", ".join(unknown)
            )

    remaining_records = list(ordered_records)
    edit_index = 0
    manual_edits = data["manual_ranking_edits"]

    def apply_active_record(record):
        active_record = {
            **record,
            "results": [
                {
                    **result,
                    "members": [
                        name
                        for name in result["members"]
                        if name in players
                    ],
                }
                for result in record["results"]
            ],
        }
        apply_match_record(players, active_record)

    while edit_index < len(manual_edits):
        after_match_id = manual_edits[edit_index]["after_match_id"]
        earlier_records = [
            record
            for record in remaining_records
            if record["id"] <= after_match_id
        ]
        remaining_records = [
            record
            for record in remaining_records
            if record["id"] > after_match_id
        ]
        for record in earlier_records:
            apply_active_record(record)

        while (
            edit_index < len(manual_edits)
            and manual_edits[edit_index]["after_match_id"] == after_match_id
        ):
            edit = manual_edits[edit_index]
            player = players.get(edit["player"])
            if player is not None:
                for field in (
                    "tier",
                    "stars",
                    "win_streak",
                    "play_streak",
                    "off_streak",
                ):
                    player[field] = edit["state"][field]
                # Edits saved before lose_streak existed keep the replayed value.
                if "lose_streak" in edit["state"]:
                    player["lose_streak"] = edit["state"]["lose_streak"]
            edit_index += 1

    for record in remaining_records:
        apply_active_record(record)

    data["players"] = players
    refresh_history()


def player_rows():
    """Return all players as sorted API rows."""
    rows = [
        {
            "name": name,
            "tier": player["tier"],
            "tier_points": TIER_POINTS[player["tier"]],
            "stars": player["stars"],
            "win_streak": player["win_streak"],
            "lose_streak": player.get("lose_streak", 0),
            "play_streak": player["play_streak"],
            "off_streak": player["off_streak"],
            "style": data.get("player_styles", {}).get(name, ""),
            "icon": data.get("player_icons", {}).get(name, ""),
        }
        for name, player in data["players"].items()
    ]

    rows.sort(
        key=lambda player: (
            player["tier"],
            -player["stars"],
            player["name"].casefold(),
        )
    )

    return rows


def hidden_match_count():
    record_ids = {record["id"] for record in data["match_records"]}
    return len(record_ids & set(data["hidden_match_ids"]))


def last_player_edit_batch():
    """
    The most recent save of player edits: the trailing manual edits that share
    one batch (an edit saved without a batch is a batch of its own).
    """
    edits = data["manual_ranking_edits"]
    if not edits:
        return []
    batch = edits[-1].get("batch")
    if batch is None:
        return [edits[-1]]
    count = 0
    for edit in reversed(edits):
        if edit.get("batch") != batch:
            break
        count += 1
    return edits[-count:]


def last_player_edit_undo_problem(batch):
    """Why the last edit cannot be undone, or None if it can."""
    if not batch:
        return "There is no player edit to undo."
    if any(not isinstance(edit.get("previous"), dict) for edit in batch):
        return "This edit was saved before undo existed, so it cannot be undone."
    latest_match = max((record["id"] for record in data["match_records"]), default=0)
    if latest_match > batch[0]["after_match_id"]:
        return "A match was recorded after this edit, so it can no longer be undone."
    if any(edit["player"] not in data["players"] for edit in batch):
        return "A player in this edit was removed, so it cannot be undone."
    return None


def last_player_edit_info():
    batch = last_player_edit_batch()
    if not batch:
        return None
    problem = last_player_edit_undo_problem(batch)
    return {
        "names": [edit["player"] for edit in batch],
        "edited_at": batch[-1].get("edited_at"),
        "undoable": problem is None,
        "reason": problem,
    }


def build_state(handler):
    current_user = get_current_user(handler)

    result = {
        "bootstrap_required": bootstrap_required(),
        "current_user": (
            public_user(current_user) if current_user else None
        ),
        "players": player_rows(),
        "match_history": copy.deepcopy(data["match_history"]),
        "streak_rules": copy.deepcopy(data["streak_rules"]),
        "custom_looks": copy.deepcopy(data["custom_looks"]),
    }

    if current_user:
        # Visible to authenticated users.
        result["match_logs"] = copy.deepcopy(data["match_logs"])
        result["match_log_limit"] = MAX_MATCH_LOGS
        result["drink_shop"] = copy.deepcopy(drink_shop)

    if current_user and current_user["role"] == "Admin":
        result["users"] = [
            public_user(user) for user in data["users"]
        ]
        result["pending_user_approval_count"] = sum(
            not user.get("approved", True) for user in data["users"]
        )
        result["source_match_count"] = len(data["match_records"])
        result["hidden_match_count"] = hidden_match_count()
        result["last_player_edit"] = last_player_edit_info()

    return result


def backfill_lose_streaks():
    """Fill lose_streak for data saved before it existed by replaying matches."""
    with DATA_LOCK:
        if all("lose_streak" in player for player in data["players"].values()):
            return
        try:
            rebuild_ranking()
        except ValueError:
            for player in data["players"].values():
                player.setdefault("lose_streak", 0)
        save_data()


backfill_lose_streaks()
