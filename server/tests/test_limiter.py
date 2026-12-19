import pytest

from app.sources.moxfield import limiter


@pytest.fixture
def clock(monkeypatch):
    t = {"now": 1000.0, "slept": []}
    monkeypatch.setattr(limiter.time, "monotonic", lambda: t["now"])

    def sleep(d):
        t["slept"].append(d)
        t["now"] += d

    monkeypatch.setattr(limiter.time, "sleep", sleep)
    return t


def test_spacing_at_5rps(clock, monkeypatch):
    monkeypatch.setattr(limiter, "MAX_REQUESTS_PER_SECOND", 5.0)
    stamps = []
    for _ in range(20):
        limiter.acquire()
        stamps.append(clock["now"])
    gaps = [b - a for a, b in zip(stamps, stamps[1:])]
    assert min(gaps) >= 0.2 - 1e-9
    assert stamps[-1] - stamps[0] >= 19 * 0.2 - 1e-9


def test_first_call_does_not_wait(clock):
    limiter.acquire()
    assert clock["slept"] == []


def test_busy_when_queue_too_long(clock, monkeypatch):
    monkeypatch.setattr(limiter, "_next_slot", clock["now"] + 100)
    with pytest.raises(limiter.RateLimitBusy):
        limiter.acquire()


def test_real_clock_threads_spaced():
    import threading, time

    stamps = []

    def hit():
        limiter.acquire()
        stamps.append(time.monotonic())

    ts = [threading.Thread(target=hit) for _ in range(4)]
    [t.start() for t in ts]
    [t.join() for t in ts]
    stamps.sort()
    assert min(b - a for a, b in zip(stamps, stamps[1:])) >= 0.2 - 0.02
