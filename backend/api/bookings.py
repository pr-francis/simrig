"""J2 Create and J3 Update: bookings, their status and their lap times."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from flask import jsonify, request, url_for

from ..db import get_db, write_transaction
from . import bp
from .common import (
    ApiError,
    from_minute,
    is_id,
    is_int,
    json_body,
    now,
    opening_hours,
    parse_day,
    parse_start,
    require_staff,
    require_user,
    slot_length,
    to_minute,
    to_stamp,
)

MIN_MINUTES, MAX_MINUTES = 30, 120
MAX_UPCOMING = 2
MIN_LAP_MS, MAX_LAP_MS = 10_000, 900_000  # 0:10.000 to 15:00.000

# The fixed order staff progress a booking in. Anything else is a 409.
TRANSITIONS = {
    "booked": {"checked_in", "no_show"},
    "checked_in": {"completed"},
}
STAFF_STATUSES = ("checked_in", "completed", "no_show")
STATUS_LABELS = {
    "booked": "booked",
    "checked_in": "checked in",
    "completed": "completed",
    "no_show": "no-show",
    "cancelled": "cancelled",
}

_BOOKING_SELECT = """
    SELECT b.id, b.status, b.start_time, b.end_time, b.created_at,
           r.id AS rig_id, r.name AS rig_name, r.setup_type AS rig_setup,
           u.id AS user_id, u.name AS user_name
    FROM bookings b
    JOIN rigs r ON r.id = b.rig_id
    JOIN users u ON u.id = b.user_id
"""


def _laps_for(booking_ids: list[int]) -> dict[int, list[dict[str, Any]]]:
    laps: dict[int, list[dict[str, Any]]] = {booking_id: [] for booking_id in booking_ids}
    if not booking_ids:
        return laps
    marks = ",".join("?" for _ in booking_ids)
    rows = get_db().execute(
        f"""SELECT l.id, l.booking_id, l.lap_ms, l.recorded_at,
                   t.id AS track_id, t.name AS track_name, c.id AS car_id, c.name AS car_name
            FROM lap_times l
            JOIN tracks t ON t.id = l.track_id
            JOIN cars c ON c.id = l.car_id
            WHERE l.booking_id IN ({marks})
            ORDER BY l.id""",
        booking_ids,
    ).fetchall()
    for row in rows:
        laps[row["booking_id"]].append(_lap_json(row))
    return laps


def _lap_json(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "lap_ms": row["lap_ms"],
        "track": {"id": row["track_id"], "name": row["track_name"]},
        "car": {"id": row["car_id"], "name": row["car_name"]},
        "recorded_at": row["recorded_at"],
    }


def _booking_json(row: Any, laps: list[dict[str, Any]]) -> dict[str, Any]:
    start, end = from_minute(row["start_time"]), from_minute(row["end_time"])
    return {
        "id": row["id"],
        "status": row["status"],
        "start": row["start_time"],
        "end": row["end_time"],
        "duration_minutes": int((end - start).total_seconds() // 60),
        "created_at": row["created_at"],
        "rig": {"id": row["rig_id"], "name": row["rig_name"], "setup_type": row["rig_setup"]},
        "user": {"id": row["user_id"], "name": row["user_name"]},
        "laps": laps,
    }


def _load_booking(booking_id: int) -> dict[str, Any]:
    row = get_db().execute(_BOOKING_SELECT + " WHERE b.id = ?", (booking_id,)).fetchone()
    return _booking_json(row, _laps_for([booking_id])[booking_id])


# --- J2: create -------------------------------------------------------------------


@bp.post("/bookings")
def create_booking():
    user = require_user()
    if user["role"] != "player":
        raise ApiError(403, "Only player accounts can book rigs.")

    data = json_body()
    rig_id, minutes = data.get("rig_id"), data.get("duration_minutes")
    if not is_id(rig_id):
        raise ApiError(400, "Choose a rig.", "rig_id")
    start = parse_start(data.get("start"))
    slot = int(slot_length().total_seconds() // 60)
    if (start.hour * 60 + start.minute) % slot:
        raise ApiError(400, "Sessions start on the hour or the half hour.", "start")
    if not is_int(minutes):
        raise ApiError(400, "Duration must be a whole number of minutes.", "duration_minutes")
    if not MIN_MINUTES <= minutes <= MAX_MINUTES:
        raise ApiError(400, "Duration must be between 30 and 120 minutes.", "duration_minutes")
    if minutes % slot:
        raise ApiError(400, "Duration must be 30, 60, 90 or 120 minutes.", "duration_minutes")
    end = start + timedelta(minutes=minutes)

    with write_transaction() as db:
        rig = db.execute("SELECT id, name, status FROM rigs WHERE id = ?", (rig_id,)).fetchone()
        if rig is None:
            raise ApiError(400, "That rig does not exist.", "rig_id")
        if rig["status"] != "active":
            raise ApiError(409, f"{rig['name']} is under maintenance and cannot be booked.", "rig_id")

        current = now()
        if start <= current:
            raise ApiError(400, "Start time must be in the future.", "start")
        opening, closing = opening_hours(start.date())
        if start < opening or end > closing:
            raise ApiError(
                400,
                f"Sessions must start and end between {opening:%H:%M} and {closing:%H:%M}.",
                "start",
            )

        clash = db.execute(
            "SELECT 1 FROM bookings WHERE rig_id = ? AND status IN ('booked', 'checked_in')"
            " AND start_time < ? AND end_time > ? LIMIT 1",
            (rig_id, to_minute(end), to_minute(start)),
        ).fetchone()
        if clash:
            raise ApiError(409, "That time overlaps another booking on this rig.", "start")

        upcoming = db.execute(
            "SELECT COUNT(*) FROM bookings WHERE user_id = ? AND status = 'booked' AND start_time > ?",
            (user["id"], to_minute(current)),
        ).fetchone()[0]
        if upcoming >= MAX_UPCOMING:
            raise ApiError(
                409,
                "You already have two upcoming bookings. Cancel one or wait until one starts.",
            )

        cur = db.execute(
            "INSERT INTO bookings (user_id, rig_id, start_time, end_time, status, created_at)"
            " VALUES (?, ?, ?, ?, 'booked', ?)",
            (user["id"], rig_id, to_minute(start), to_minute(end), to_stamp(current)),
        )
        booking_id = cur.lastrowid

    response = jsonify(_load_booking(booking_id))
    response.status_code = 201
    response.headers["Location"] = url_for("api.get_booking", booking_id=booking_id)
    return response


# --- Read ---------------------------------------------------------------------------


@bp.get("/bookings")
def list_bookings():
    """Staff: every booking on one day (default today). Players: their own bookings."""
    user = require_user()
    raw_day = request.args.get("date")
    db = get_db()

    if user["role"] == "staff":
        day = parse_day(raw_day)
        rows = db.execute(
            _BOOKING_SELECT + " WHERE b.start_time >= ? AND b.start_time < ? ORDER BY b.start_time, b.id",
            (f"{day.isoformat()}T00:00", f"{(day + timedelta(days=1)).isoformat()}T00:00"),
        ).fetchall()
        shown_day = day.isoformat()
    elif raw_day:
        day = parse_day(raw_day)
        rows = db.execute(
            _BOOKING_SELECT + " WHERE b.user_id = ? AND b.start_time >= ? AND b.start_time < ?"
            " ORDER BY b.start_time, b.id",
            (user["id"], f"{day.isoformat()}T00:00", f"{(day + timedelta(days=1)).isoformat()}T00:00"),
        ).fetchall()
        shown_day = day.isoformat()
    else:
        rows = db.execute(
            _BOOKING_SELECT + " WHERE b.user_id = ? ORDER BY b.start_time, b.id", (user["id"],)
        ).fetchall()
        shown_day = None

    laps = _laps_for([row["id"] for row in rows])
    return jsonify(date=shown_day, bookings=[_booking_json(row, laps[row["id"]]) for row in rows])


@bp.get("/bookings/<id:booking_id>")
def get_booking(booking_id: int):
    user = require_user()
    row = get_db().execute("SELECT user_id FROM bookings WHERE id = ?", (booking_id,)).fetchone()
    if row is None:
        raise ApiError(404, "Booking not found.")
    if user["role"] != "staff" and row["user_id"] != user["id"]:
        raise ApiError(403, "You can only view your own bookings.")
    return jsonify(_load_booking(booking_id))


# --- Cancel (players) -----------------------------------------------------------


@bp.delete("/bookings/<id:booking_id>")
def cancel_booking(booking_id: int):
    """A player cancels one of their own future bookings. The row is kept as 'cancelled'."""
    user = require_user()
    with write_transaction() as db:
        row = db.execute(
            "SELECT user_id, status, start_time FROM bookings WHERE id = ?", (booking_id,)
        ).fetchone()
        if row is None:
            raise ApiError(404, "Booking not found.")
        if row["user_id"] != user["id"]:
            raise ApiError(403, "You can only cancel your own bookings.")
        if row["status"] != "booked":
            raise ApiError(409, f"This booking is {STATUS_LABELS[row['status']]} and cannot be cancelled.")
        if from_minute(row["start_time"]) <= now():
            raise ApiError(409, "This session has already started and cannot be cancelled.")
        db.execute("UPDATE bookings SET status = 'cancelled' WHERE id = ?", (booking_id,))
    return jsonify(_load_booking(booking_id))


# --- J3: staff update ---------------------------------------------------------------


@bp.patch("/bookings/<id:booking_id>")
def update_booking_status(booking_id: int):
    require_staff()
    target = json_body().get("status")
    if not isinstance(target, str) or target not in STAFF_STATUSES:
        raise ApiError(400, "Status must be checked_in, completed or no_show.", "status")

    with write_transaction() as db:
        row = db.execute("SELECT status FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if row is None:
            raise ApiError(404, "Booking not found.")
        current = row["status"]
        if target not in TRANSITIONS.get(current, set()):
            message = f"Cannot change a booking from {STATUS_LABELS[current]} to {STATUS_LABELS[target]}."
            if current == "booked" and target == "completed":
                message += " It must be checked in first."
            raise ApiError(409, message, "status")
        db.execute("UPDATE bookings SET status = ? WHERE id = ?", (target, booking_id))
    return jsonify(_load_booking(booking_id))


@bp.post("/bookings/<id:booking_id>/laps")
def add_lap(booking_id: int):
    staff = require_staff()
    data = json_body()
    track_id, car_id, lap_ms = data.get("track_id"), data.get("car_id"), data.get("lap_ms")
    if not is_id(track_id):
        raise ApiError(400, "Choose a track.", "track_id")
    if not is_id(car_id):
        raise ApiError(400, "Choose a car.", "car_id")
    if not is_int(lap_ms) or not MIN_LAP_MS <= lap_ms <= MAX_LAP_MS:
        raise ApiError(400, "Lap time must be between 0:10.000 and 15:00.000.", "lap_ms")

    with write_transaction() as db:
        booking = db.execute("SELECT status FROM bookings WHERE id = ?", (booking_id,)).fetchone()
        if booking is None:
            raise ApiError(404, "Booking not found.")
        track = db.execute("SELECT id, name FROM tracks WHERE id = ?", (track_id,)).fetchone()
        if track is None:
            raise ApiError(400, "That track does not exist.", "track_id")
        car = db.execute("SELECT id, name FROM cars WHERE id = ?", (car_id,)).fetchone()
        if car is None:
            raise ApiError(400, "That car does not exist.", "car_id")
        if booking["status"] not in ("checked_in", "completed"):
            raise ApiError(
                409,
                f"Laps can only be added to a checked-in or completed booking. This one is "
                f"{STATUS_LABELS[booking['status']]}.",
            )
        recorded_at = to_stamp(now())
        cur = db.execute(
            "INSERT INTO lap_times (booking_id, track_id, car_id, lap_ms, recorded_by, recorded_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (booking_id, track_id, car_id, lap_ms, staff["id"], recorded_at),
        )
        lap = {
            "id": cur.lastrowid,
            "booking_id": booking_id,
            "lap_ms": lap_ms,
            "track": {"id": track["id"], "name": track["name"]},
            "car": {"id": car["id"], "name": car["name"]},
            "recorded_at": recorded_at,
        }
    return jsonify(lap), 201
