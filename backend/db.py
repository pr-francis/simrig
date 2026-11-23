"""SQLite access: one connection per request, schema and seed loading, demo data."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta
from pathlib import Path
from typing import Iterator

import click
from flask import Flask, current_app, g

BACKEND_DIR = Path(__file__).resolve().parent


def get_db() -> sqlite3.Connection:
    """Return this request's connection, opening it on first use.

    isolation_level=None puts the connection in autocommit mode, so the only
    transactions are the explicit ones opened by write_transaction().
    """
    if "db" not in g:
        conn = sqlite3.connect(current_app.config["DATABASE"], isolation_level=None, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        g.db = conn
    return g.db


def close_db(_error: BaseException | None = None) -> None:
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


@contextmanager
def write_transaction() -> Iterator[sqlite3.Connection]:
    """Run checks and writes under SQLite's write lock.

    BEGIN IMMEDIATE takes the lock before the first read, so two requests can
    never both pass the overlap check and then both insert a clashing booking.
    """
    db = get_db()
    db.execute("BEGIN IMMEDIATE")
    try:
        yield db
    except BaseException:
        db.execute("ROLLBACK")
        raise
    db.execute("COMMIT")


def init_db(demo: bool = False) -> None:
    """Drop and recreate every table from schema.sql, then load seed.sql."""
    db = get_db()
    schema = (BACKEND_DIR / "schema.sql").read_text(encoding="utf-8")
    seed = (BACKEND_DIR / "seed.sql").read_text(encoding="utf-8")
    db.executescript(schema)
    db.executescript(f"BEGIN;\n{seed}\nCOMMIT;")
    if demo:
        seed_demo_bookings(db, current_app.config["CLOCK"]())


# (day offset, rig id, demo driver id, start "HH:MM", minutes). Each driver has at
# most two upcoming sessions, so the demo data obeys the booking rules itself.
DEMO_BOOKINGS = [
    (0, 1, 7, "13:00", 60),
    (0, 3, 3, "18:00", 90),
    (0, 5, 4, "20:00", 60),
    (1, 6, 8, "12:00", 60),
    (1, 3, 5, "17:00", 60),
    (1, 5, 9, "18:00", 60),
    (1, 4, 6, "19:00", 120),
    (2, 1, 4, "16:00", 60),
    (2, 6, 3, "18:30", 90),
]


def seed_demo_bookings(db: sqlite3.Connection, now: datetime) -> int:
    """Add a few upcoming bookings by demo drivers so the slot strips are not empty.

    Times are relative to `now`, so the data looks right on whatever day the
    database is created. Sessions that would already have started are skipped.
    """
    created = now.strftime("%Y-%m-%dT%H:%M:%S")
    added = 0
    for day_offset, rig_id, user_id, start_hm, minutes in DEMO_BOOKINGS:
        day = (now + timedelta(days=day_offset)).date()
        start = datetime.combine(day, datetime.strptime(start_hm, "%H:%M").time())
        if start <= now:
            continue
        end = start + timedelta(minutes=minutes)
        db.execute(
            "INSERT INTO bookings (user_id, rig_id, start_time, end_time, status, created_at)"
            " VALUES (?, ?, ?, ?, 'booked', ?)",
            (user_id, rig_id, start.strftime("%Y-%m-%dT%H:%M"), end.strftime("%Y-%m-%dT%H:%M"), created),
        )
        added += 1
    return added


@click.command("init-db")
@click.option("--no-demo", is_flag=True, help="Skip the upcoming demo bookings.")
def init_db_command(no_demo: bool) -> None:
    """Recreate the database from schema.sql and seed.sql (deletes existing data)."""
    init_db(demo=not no_demo)
    click.echo(f"Initialised {current_app.config['DATABASE']}")


def init_app(app: Flask) -> None:
    app.teardown_appcontext(close_db)
    app.cli.add_command(init_db_command)
