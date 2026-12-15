import logging
import sys

logger = logging.getLogger("uvicorn.error")
logger.setLevel(logging.INFO)
# Our handler below formats these; propagating would print every line twice
logger.propagate = False

if not logger.handlers:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(logging.Formatter("[%(levelname)s] %(message)s"))
    logger.addHandler(handler)
