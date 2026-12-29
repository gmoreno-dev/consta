import os
import time

import psycopg
import pytest

from app import db


@pytest.fixture
def user(conn):
    return conn.execute(
        "insert into users (name, email, password_hash) values ('Teste', 'Teste@consta.app', 'x') returning id"
    ).fetchone()["id"]


def test_email_is_unique_ignoring_case(conn, user):
    with pytest.raises(psycopg.errors.UniqueViolation):
        conn.execute("insert into users (name, email, password_hash) values ('Outro', 'teste@CONSTA.app', 'x')")


def test_only_one_active_plan(conn, user):
    conn.execute("insert into plans (user_id, made_by, active) values (%s, 'rules', false)", [user])
    conn.execute("insert into plans (user_id, made_by) values (%s, 'rules')", [user])
    with pytest.raises(psycopg.errors.UniqueViolation):
        conn.execute("insert into plans (user_id, made_by) values (%s, 'ai')", [user])


def test_every_muscle_has_a_painless_exercise_everywhere(conn):
    # build_plan counts on this: whatever hurts, no muscle is left without an exercise.
    missing = conn.execute(
        """select place, muscle
           from unnest('{gym,home_dumbbells}'::text[]) place
           cross join (select distinct muscle from exercises) m
           where not exists (select from exercises e where e.muscle = m.muscle
                             and place = any(e.places) and e.pain_areas = '{}')"""
    ).fetchall()
    assert missing == []


def test_connections_are_reused_clean_and_replaced_when_old(conn, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    monkeypatch.setattr(db, "_idle", [])
    with db._transaction() as first:
        pass
    with pytest.raises(ZeroDivisionError), db._transaction() as same:
        assert same is first
        same.execute("create table leftover ()")
        1 / 0
    with db._transaction() as same:
        assert same is first and same.execute("select to_regclass('leftover') as found").fetchone() == {"found": None}
    db._idle[0] = (time.monotonic() - 61, first)
    with db._transaction() as fresh:
        assert first.closed and not fresh.closed
    fresh.close()
