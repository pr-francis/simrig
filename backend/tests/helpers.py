"""Constants and helpers shared by the API tests."""

from __future__ import annotations

import sqlite3
from datetime import datetime

# Seed ids (see backend/seed.sql)
STAFF_ID = 1
PLAYER_ID = 2
OTHER_PLAYER_ID = 3  # Omar Hassan, a demo driver

RIG_SINGLE = 1        # Parabolica, single screen
RIG_MAINTENANCE = 2   # Copse, single screen, in maintenance
RIG_TRIPLE = 3        # Eau Rouge, triple screen
RIG_TRIPLE_VR = 4     # 130R, triple screen with a VR headset
RIG_VR = 5            # Ascari, VR
RIG_VR_2 = 6          # Casino, VR

MONZA, SPA, SUZUKA = 1, 2, 3
PORSCHE, ZONDA, BMW, COUNTACH = 1, 2, 3, 4

TODAY = "2026-11-23"
TOMORROW = "2026-11-24"


class Clock:
    """A clock the tests can move. The app reads the time through it."""

    def __init__(self, now: datetime) -> None:
        self.now = now

    def __call__(self) -> datetime:
        return self.now


def login(client, user_id: int) -> None:
    """Log in without paying for a password hash; /api/login has its own tests."""
    with client.session_transaction() as session:
        session["user_id"] = user_id


def query(app, sql: str, *args) -> list[sqlite3.Row]:
    """Read the database directly, the way the evidence run does."""
    conn = sqlite3.connect(app.config["DATABASE"])
    conn.row_factory = sqlite3.Row
    try:
        return conn.execute(sql, args).fetchall()
    finally:
        conn.close()


def count_bookings(app) -> int:
    return query(app, "SELECT COUNT(*) AS n FROM bookings")[0]["n"]


def book(client, rig_id: int = RIG_VR, start: str = f"{TOMORROW}T18:00", minutes: int = 60):
    return client.post(
        "/api/bookings",
        json={"rig_id": rig_id, "start": start, "duration_minutes": minutes},
    )
