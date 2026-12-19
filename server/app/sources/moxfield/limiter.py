import os
import threading
import time

MAX_REQUESTS_PER_SECOND = float(os.getenv("MOXFIELD_MAX_RPS", "5"))
MAX_WAIT_S = 15.0


class RateLimitBusy(Exception):
    pass


_lock = threading.Lock()
_next_slot = 0.0


def acquire() -> None:
    """Block until this process may send its next Moxfield request.

    Requests are spaced evenly (no bursts) at MAX_REQUESTS_PER_SECOND. A single
    server process is assumed, so the lock is in-process. If the queue is so long
    that the wait would exceed MAX_WAIT_S, give up instead of piling on.
    """
    global _next_slot
    interval = 1.0 / MAX_REQUESTS_PER_SECOND
    with _lock:
        now = time.monotonic()
        slot = max(now, _next_slot)
        if slot - now > MAX_WAIT_S:
            raise RateLimitBusy()
        _next_slot = slot + interval
    delay = slot - time.monotonic()
    if delay > 0:
        time.sleep(delay)
