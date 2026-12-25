import pytest

from app.db import Database

STALE = 'Hrana: `api error: `status=404 Not Found, body={"error":"stream not found: a:b"}``'


class FakeConn:
    def __init__(self, error=None):
        self.error = error
        self.statements = []
        self.commits = 0

    def execute(self, sql, params=()):
        if self.error:
            raise ValueError(self.error)
        self.statements.append(sql)
        return self

    def fetchall(self):
        return [(1,)]

    def commit(self):
        self.commits += 1

    def close(self):
        pass


def make_db(*conns):
    """A database whose first connection is already open, as after an idle spell."""
    remaining = list(conns)
    d = Database(lambda: remaining.pop(0), [])
    d._connect()
    return d


def test_read_reconnects_when_stream_expired():
    fresh = FakeConn()
    d = make_db(FakeConn(STALE), fresh)
    assert d.fetch_one("SELECT 1") == (1,)
    assert d._conn is fresh


def test_write_reconnects_when_stream_expired():
    fresh = FakeConn()
    make_db(FakeConn(STALE), fresh).execute("INSERT")
    assert fresh.statements == ["INSERT"]
    assert fresh.commits == 1


def test_other_errors_are_not_retried():
    fresh = FakeConn()
    d = make_db(FakeConn("connection reset"), fresh)
    with pytest.raises(ValueError, match="connection reset"):
        d.execute("INSERT")
    assert fresh.statements == []


def test_retries_only_once():
    spare = FakeConn()
    d = make_db(FakeConn(STALE), FakeConn(STALE), spare)
    with pytest.raises(ValueError, match="stream not found"):
        d.fetch_all("SELECT 1")
    assert spare.statements == []
