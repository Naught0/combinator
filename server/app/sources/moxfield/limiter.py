import os
import threading
import time
from contextlib import contextmanager
from contextvars import ContextVar

MAX_WAIT_S = 15.0
BULK_MAX_WAIT_S = 45.0


class RateLimitBusy(Exception):
    pass


class Bucket:
    """Evenly spaced request slots (no bursts) for one class of Moxfield traffic."""

    def __init__(self, rps: float, max_wait: float = MAX_WAIT_S):
        self.rps = rps
        self.max_wait = max_wait
        self._lock = threading.Lock()
        self._next_slot = 0.0

    def reset(self) -> None:
        with self._lock:
            self._next_slot = 0.0

    def acquire(self) -> None:
        """Block until the next slot; give up if the queue is too long to wait out.

        A single server process is assumed, so the lock is in-process.
        """
        with self._lock:
            now = time.monotonic()
            slot = max(now, self._next_slot)
            if slot - now > self.max_wait:
                raise RateLimitBusy()
            self._next_slot = slot + 1.0 / self.rps
        delay = slot - time.monotonic()
        if delay > 0:
            time.sleep(delay)


interactive = Bucket(float(os.getenv("MOXFIELD_MAX_RPS", "5")))
bulk = Bucket(float(os.getenv("MOXFIELD_BULK_MAX_RPS", "2")), max_wait=BULK_MAX_WAIT_S)

_current: ContextVar[Bucket] = ContextVar("moxfield_bucket", default=interactive)


@contextmanager
def bulk_mode():
    """Route this thread's Moxfield requests through the bulk bucket (indexing, refresh)."""
    token = _current.set(bulk)
    try:
        yield
    finally:
        _current.reset(token)


def acquire() -> None:
    _current.get().acquire()
