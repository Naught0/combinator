import requests
from fastapi import HTTPException

from app.sources.moxfield.api import MoxfieldError, MoxfieldNotFoundError


def deck_load_error(e: Exception) -> HTTPException:
    """Map a deck-loading failure to 404 for genuinely missing decks, 502 for upstream trouble."""
    if isinstance(e, MoxfieldNotFoundError) or (
        isinstance(e, requests.HTTPError)
        and e.response is not None
        and e.response.status_code in (403, 404)
    ):
        return HTTPException(status_code=404, detail="Deck not found")
    if isinstance(e, (MoxfieldError, requests.RequestException)):
        return HTTPException(status_code=502, detail="Could not load the deck from its source")
    return HTTPException(status_code=404, detail="Deck not found")
