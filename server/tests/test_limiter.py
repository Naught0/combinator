import threading
import time

import pytest

from app.sources.moxfield import api, limiter


@pytest.fixture
def clock(monkeypatch):
    t = {"now": 1000.0, "slept": []}
    monkeypatch.setattr(limiter.time, "monotonic", lambda: t["now"])

    def sleep(d):
        t["slept"].append(d)
        t["now"] += d

    monkeypatch.setattr(limiter.time, "sleep", sleep)
    return t


def test_spacing_at_5rps(clock):
    bucket = limiter.Bucket(5.0)
    stamps = []
    for _ in range(20):
        bucket.acquire()
        stamps.append(clock["now"])
    gaps = [b - a for a, b in zip(stamps, stamps[1:])]
    assert min(gaps) >= 0.2 - 1e-9
    assert stamps[-1] - stamps[0] >= 19 * 0.2 - 1e-9


def test_first_call_does_not_wait(clock):
    limiter.Bucket(5.0).acquire()
    assert clock["slept"] == []


def test_busy_when_queue_too_long(clock):
    bucket = limiter.Bucket(5.0)
    bucket._next_slot = clock["now"] + 100
    with pytest.raises(limiter.RateLimitBusy):
        bucket.acquire()


def test_buckets_are_independent(clock):
    interactive, bulk = limiter.Bucket(5.0), limiter.Bucket(5.0)
    for _ in range(10):
        bulk.acquire()
    clock["slept"].clear()
    interactive.acquire()
    assert clock["slept"] == []


def test_bulk_mode_uses_bulk_bucket_only(monkeypatch):
    calls = []
    monkeypatch.setattr(limiter.interactive, "acquire", lambda: calls.append("interactive"))
    monkeypatch.setattr(limiter.bulk, "acquire", lambda: calls.append("bulk"))
    limiter.acquire()
    with limiter.bulk_mode():
        limiter.acquire()
    limiter.acquire()
    assert calls == ["interactive", "bulk", "interactive"]


def test_bulk_mode_does_not_leak_into_other_threads(monkeypatch):
    calls = []
    monkeypatch.setattr(limiter.interactive, "acquire", lambda: calls.append("interactive"))
    monkeypatch.setattr(limiter.bulk, "acquire", lambda: calls.append("bulk"))
    with limiter.bulk_mode():
        t = threading.Thread(target=limiter.acquire)
        t.start()
        t.join()
    assert calls == ["interactive"]


def test_refresh_and_index_requests_use_bulk_bucket(monkeypatch):
    from app import indexing, refresh

    seen = []
    monkeypatch.setattr(limiter.interactive, "acquire", lambda: seen.append("interactive"))
    monkeypatch.setattr(limiter.bulk, "acquire", lambda: seen.append("bulk"))

    def probe(*args, **kwargs):
        api._throttle()
        raise api.NoDecksFoundError()

    monkeypatch.setattr(api, "get_moxfield_user_decks", probe)
    monkeypatch.setattr(indexing, "get_moxfield_user_decks", probe)

    refresh.refresh_user("someone")
    assert seen == ["bulk"]
    seen.clear()
    indexing._run_crawl("someone", "token")
    assert seen == ["interactive"]  # _run_crawl alone is not bulk-wrapped
    seen.clear()
    indexing._run("someone", "token")
    assert seen == ["bulk"]
    seen.clear()
    api._throttle()
    assert seen == ["interactive"]


def test_real_clock_threads_spaced():
    bucket = limiter.Bucket(5.0)
    stamps = []

    def hit():
        bucket.acquire()
        stamps.append(time.monotonic())

    ts = [threading.Thread(target=hit) for _ in range(4)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    stamps.sort()
    assert min(b - a for a, b in zip(stamps, stamps[1:])) >= 0.2 - 0.02


def test_queue_depth_is_bounded_by_max_wait():
    bucket = limiter.Bucket(1.0, max_wait=3.0)
    bucket._next_slot = time.monotonic() + 3.5
    with pytest.raises(limiter.RateLimitBusy):
        bucket.acquire()
    bucket._next_slot = time.monotonic() + 2.0
    before = bucket._next_slot
    bucket._next_slot = before  # a waiter inside the bound is queued behind the others
    t = threading.Thread(target=bucket.acquire, daemon=True)
    t.start()
    time.sleep(0.1)
    assert bucket._next_slot == pytest.approx(before + 1.0, abs=0.01)


def test_bulk_bucket_tolerates_a_longer_queue():
    assert limiter.bulk.max_wait > limiter.interactive.max_wait
