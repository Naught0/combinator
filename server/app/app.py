import os

import sentry_sdk
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes import api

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
    origins = ["*"]
    import requests_cache

    requests_cache.install_cache(
        "cache", allowable_methods=["GET"], expire_after=60 * 60
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(api.router)
