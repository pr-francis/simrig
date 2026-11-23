"""The seed data loads, and the generated demo bookings obey the booking rules."""

from collections import Counter
from datetime import datetime

from backend.app import create_app
from backend.tests.helpers import Clock, query


def test_seed_loads_every_table(app):
    counts = {
        table: query(app, f"SELECT COUNT(*) AS n FROM {table}")[0]["n"]
        for table in ("users", "rigs", "tracks", "cars", "reference_laps", "bookings", "lap_times")
    }

    assert counts == {
        "users": 9,
        "rigs": 6,
        "tracks": 3,
        "cars": 4,
        "reference_laps": 3,
        "bookings": 21,
        "lap_times": 34,
    }


def demo_app(tmp_path, now):
    return create_app(
        {
            "TESTING": True,
            "SECRET_KEY": "test-secret",
            "DATABASE": str(tmp_path / "demo.sqlite"),
            "FRONTEND_DIST": str(tmp_path),
            "CLOCK": Clock(now),
            "SEED_DEMO_BOOKINGS": True,
        }
    )


def test_demo_bookings_are_upcoming_and_obey_the_rules(tmp_path):
    now = datetime(2026, 11, 23, 9, 0)
    app = demo_app(tmp_path, now)

    rows = query(app, "SELECT * FROM bookings WHERE status = 'booked' ORDER BY rig_id, start_time")

    assert len(rows) == 9
    assert all(row["start_time"] > "2026-11-23T09:00" for row in rows)
    assert all(row["user_id"] not in (1, 2) for row in rows)  # not staff, not the demo player
    for earlier, later in zip(rows, rows[1:]):
        if earlier["rig_id"] == later["rig_id"]:
            assert earlier["end_time"] <= later["start_time"]
    assert max(Counter(row["user_id"] for row in rows).values()) <= 2
    assert all(row["rig_id"] != 2 for row in rows)  # the rig in maintenance


def test_demo_bookings_skip_sessions_that_already_started(tmp_path):
    app = demo_app(tmp_path, datetime(2026, 11, 23, 19, 0))

    today = query(app, "SELECT start_time FROM bookings WHERE start_time LIKE '2026-11-23T%' AND status = 'booked'")

    assert [row["start_time"] for row in today] == ["2026-11-23T20:00"]
