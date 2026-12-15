import os

if os.getenv("ENV", "").startswith("dev"):
    from dotenv import load_dotenv

    load_dotenv()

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
