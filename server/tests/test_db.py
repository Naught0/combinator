from typing import NamedTuple, Optional

import pytest

from app import db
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


class Named(NamedTuple):
    name: str
    size: Optional[int]


def test_rows_come_back_as_the_type_asked_for():
    assert db.cache.fetch_one("SELECT 'a' AS name, NULL AS size", row=Named) == Named("a", None)
    assert db.cache.fetch_all("SELECT 1 UNION SELECT 2", row=tuple[int]) == [(1,), (2,)]
    assert db.cache.fetch_one("SELECT 'a' AS name, 1 AS size WHERE 0", row=Named) is None


def test_values_that_do_not_fit_the_type_raise_without_being_shown():
    with pytest.raises(ValueError, match=r"Named[\s\S]*0\.1") as error:
        db.cache.fetch_one("SELECT 'a' AS name, 'secret' AS size", row=Named)
    assert "secret" not in str(error.value)
    with pytest.raises(ValueError):
        db.cache.fetch_one("SELECT 1, 2", row=tuple[int])


def test_columns_in_another_order_raise():
    with pytest.raises(TypeError, match="Named has fields"):
        db.cache.fetch_one("SELECT NULL AS size, 'a' AS name", row=Named)
