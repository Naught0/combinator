import logging
import os

import sentry_sdk
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import const, db
from app import indexing as scans
from app.routes import (
    api,
    auth,
    decks_meta,
    edhrec,
    history,
    indexing,
    saved_decks,
    saved_users,
    settings,
)

if not os.getenv("ENV", "").startswith("dev"):
    sentry_sdk.init(
        # Set traces_sample_rate to 1.0 to capture 100%
        # of transactions for tracing.
        traces_sample_rate=1.0,
        _experiments={
            # Set continuous_profiling_auto_start to True
            # to automatically start the profiler on when
            # possible.
            "continuous_profiling_auto_start": True,
        },
    )


app = FastAPI()
origins = ["https://mtgcombinator.com"]
if os.getenv("ENV", "").startswith("dev"):
    origins = list({"http://localhost:3000", "http://127.0.0.1:3000", const.FRONTEND_URL})

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


try:
    db.cache.init_schema()
except Exception:
    logging.getLogger(__name__).exception("Cache database init failed; caching disabled")
    db.cache.disable()
else:
    try:
        scans.resume_interrupted()
    except Exception:
        logging.getLogger(__name__).exception("Could not resume interrupted scans")

if db.is_configured():
    try:
        db.init_schema()
    except Exception:
        logging.getLogger(__name__).exception("Turso init failed; login disabled")
        db.disable()

app.include_router(api.router)
app.include_router(auth.router)
app.include_router(indexing.router)
app.include_router(indexing.me_router)
app.include_router(decks_meta.router)
app.include_router(history.router)
app.include_router(saved_decks.router)
app.include_router(saved_users.router)
app.include_router(settings.router)
app.include_router(edhrec.router)
