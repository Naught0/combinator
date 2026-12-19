import os

from dotenv import load_dotenv

load_dotenv()

IS_DEV = os.getenv("ENV", "").startswith("dev")
USER_AGENT = os.environ["MOXFIELD_USER_AGENT"]
ACCEPT = "application/json"
COLOR_MAP = {"white": "w", "blue": "u", "black": "b", "red": "r", "green": "g"}

# Formats accepted by Commander Spellbook's `legal:` query
SPELLBOOK_FORMATS = {
    "commander",
    "pauper_commander",
    "pauper_commander_main",
    "oathbreaker",
    "predh",
    "standard_brawl",
    "brawl",
    "competitive_brawl",
    "alchemy",
    "vintage",
    "legacy",
    "premodern",
    "modern",
    "pioneer",
    "standard",
    "pauper",
}
# Source format names (lowercased, separators stripped) -> spellbook format
FORMAT_ALIASES = {
    "commander": "commander",
    "edh": "commander",
    "paupercommander": "pauper_commander",
    "pauperedh": "pauper_commander",
    "paupercommandermain": "pauper_commander_main",
    "oathbreaker": "oathbreaker",
    "predh": "predh",
    "standardbrawl": "standard_brawl",
    "brawl": "brawl",
    "historicbrawl": "brawl",
    "competitivebrawl": "competitive_brawl",
    "alchemy": "alchemy",
    "vintage": "vintage",
    "legacy": "legacy",
    "premodern": "premodern",
    "modern": "modern",
    "pioneer": "pioneer",
    "standard": "standard",
    "pauper": "pauper",
}

# Optional: Turso database + Discord OAuth (features disabled when unset)
TURSO_DATABASE_URL = os.getenv("TURSO_DATABASE_URL", "")
TURSO_AUTH_TOKEN = os.getenv("TURSO_AUTH_TOKEN", "")
CACHE_DB_PATH = os.getenv("CACHE_DB_PATH", "")
DISCORD_CLIENT_ID = os.getenv("DISCORD_CLIENT_ID", "")
DISCORD_CLIENT_SECRET = os.getenv("DISCORD_CLIENT_SECRET", "")
DISCORD_REDIRECT_URI = os.getenv("DISCORD_REDIRECT_URI", "")
SESSION_SECRET = os.getenv("SESSION_SECRET", "")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3000")
