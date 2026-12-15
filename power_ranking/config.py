import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_FILE = DATA_DIR / "data.json"
DRINK_DATA_FILE = DATA_DIR / "drink_data.json"
LEGACY_DATA_FILE = BASE_DIR / "data.json"
LEGACY_DRINK_DATA_FILE = BASE_DIR / "drink_data.json"
STATIC_DIR = BASE_DIR / "static"

HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "5000"))
SESSION_COOKIE_NAME = "power_ranking_session"
SESSION_LIFETIME_SECONDS = 8 * 60 * 60
MAX_LOGIN_FAILURES = 5
MAX_PENDING_USER_APPROVALS = 100
PASSWORD_HASH_N = 2**14
PASSWORD_HASH_R = 8
PASSWORD_HASH_P = 1
ROLES = {"Admin", "Operator", "Viewer"}
TIER_POINTS = {1: 5, 2: 4, 3: 3, 4: 2, 5: 1}
MATCH_STAR_CHANGES = {
    2: {1: 1, 2: -1},
    3: {1: 1, 2: 0, 3: -1},
    4: {1: 2, 2: 1, 3: -1, 4: -2},
}
# Ranks that count as a loss, by team count: they add to the lose streak and
# reset the win streak. Rank 1 adds to the win streak and resets the lose
# streak; any other rank leaves both streaks as they are.
MATCH_LOSING_RANKS = {
    2: {2},
    3: {3},
    4: {3, 4},
}
MAX_MATCH_LOGS = 10

# Stars a streak gives once it reaches `matches` in a row (negative = penalty).
# Admin can change these; each saved match keeps the rules it was saved with.
# Win and lose streaks give their stars once, on the match that reaches the
# count; play and off streaks keep counting and give them at every multiple
# of the count (3, 6, 9... for a count of 3).
STREAK_RULE_KEYS = ("win", "lose", "play", "off")
STREAK_RULE_MAX_MATCHES = 20
STREAK_RULE_MAX_STARS = 5
DEFAULT_STREAK_RULES = {
    "win": {"enabled": True, "matches": 3, "stars": 1},
    "lose": {"enabled": False, "matches": 3, "stars": -1},
    "play": {"enabled": True, "matches": 3, "stars": 1},
    "off": {"enabled": True, "matches": 2, "stars": -1},
}
