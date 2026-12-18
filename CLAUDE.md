# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Self-hosted web app for a casual football group: tiered power ranking, random team builder, match results, drink orders / bill splitting. Python stdlib backend (`power_ranking/`) serving a vanilla-JS frontend (`static/`). `README.md` documents user-facing features, ranking rules and roles.

## Commands

Run from the project root:

- Start server: `python run.py` (or `run.bat` on Windows). Env vars: `HOST`/`PORT` (default `127.0.0.1:5000`), `COOKIE_SECURE=1` adds `Secure` to the session cookie.
- Reset an Admin password: `python run.py --reset-admin-password <USERNAME>`
- Run tests: `node --test tests/*.test.js` (Node 22 no longer accepts a bare folder)
- Run one test: `node --test --test-name-pattern="<name>" tests/drink-settlement.test.js`

No Python dependencies, no Python tests, no build step, no linter config. Imports inside `power_ranking/` are relative (`from ..config import ...`), so run it as a package from the project root, not as loose scripts.

## Backend architecture

- **No web framework.** `server.py` runs a stdlib `ThreadingHTTPServer`. `http/handler.py` builds `PowerRankingHandler` by multiple inheritance from route mixins (`AuthRoutes`, `UserRoutes`, `PlayerRoutes`, `MatchRoutes`, `DrinkRoutes`, `HistoryRoutes`) plus `BaseHandler`.
- **Routing is manual and centralized in `http/base.py`**: `do_POST` has a path→method dict; `do_PATCH`/`do_DELETE` match path prefixes (`/api/admin/users/<name>`, `/api/admin/players/<name>`). Adding an endpoint means writing the handler in a mixin *and* registering it in `base.py`.
- **Static files are allow-listed twice** in `base.py` (the `do_GET` path set and the `serve_static_file` content-type map). A new file under `static/` returns 404 until added to both, and a new script also needs a `<script defer>` tag in `static/index.html`.
- `http/common.py` star-imports config, storage, auth, ranking and drinks services; route mixins do `from .common import *` and use those names directly.
- Auth: `require_login()` / `require_roles("Admin", "Operator", ...)` send the 401/403 response themselves and return `None`; handlers must `return` on `None`. Roles are `Admin`, `Operator`, `Viewer`. Sessions are in-memory (`auth/service.py` `SESSIONS`), so restarting the server logs everyone out. Passwords use scrypt.

## Data model and persistence

- State lives in module-level dicts in `storage/repository.py`: `data, drink_shop = load_data()` runs **at import time**, creating/migrating `data/data.json` and `data/drink_data.json` (legacy root-level files are migrated on load). Mutate them in place under `DATA_LOCK` (an `RLock`), then call `save_data()` (atomic temp file + `os.replace`). Drink-shop data is persisted separately via `write_drink_data_file` / `drinks/service.replace_drink_shop`. `data/` is gitignored runtime data — don't edit it while the server runs.
- **`match_records` are the source of truth; `players` and `match_history` are derived.** `ranking/service.rebuild_ranking()` replays `initial_players` → match records (sorted by date, id) → `manual_ranking_edits` (each anchored by `after_match_id`) to recompute `players`, then `refresh_history()` rebuilds `match_history` minus `hidden_match_ids`. Adding a match applies it incrementally (`apply_match_record`), but deleting/editing matches or players must call `rebuild_ranking()`.
- Each match record stores a snapshot of the `streak_rules` in force when it was saved (`match_streak_rules(record)`), so changing rules never rewrites past results during replay.
- Deleted players are tracked in `deleted_players` and filtered out during replay rather than erasing their past records.
- Ranking constants live in `config.py` (`TIER_POINTS`, `MATCH_STAR_CHANGES` keyed by team count 2–4, `MAX_MATCH_LOGS`); tier/star movement is `transition_stars()` in `ranking/service.py` (Tier 1 highest; 4 stars promotes to 0, below 0 demotes to 3; Tier 1 caps at 10).
- `GET /api/state` (`build_state`) returns the whole app state the frontend renders from; most mutating endpoints return updated `players` too.

## Frontend

`static/` is vanilla JS with no bundler or modules: classic `defer` scripts share one global scope, loaded in the order listed in `index.html`. `app.js` defines shared state, helpers (`$`, `$$`, `API`), themes and injected CSS; `js/features/*.js` render each tab; `events.js`, `form-events.js`, `click-events.js` and `change-events.js` hold delegated document-level handlers; `bootstrap.js` runs `start()`. Ranking export encryption is client-side WebCrypto in `js/features/ranking.js` (needs a secure context: https or localhost).

The Node test loads `static/js/features/drink-orders.js` into a `vm` context and calls its globals (e.g. `calculateDrinkSettlement`), so functions in feature files must stay globally callable without DOM access at load time.
