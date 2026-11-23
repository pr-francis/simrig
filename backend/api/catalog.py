"""J1 Browse: rigs with a free-slot strip for one day, plus the track and car lists."""

from __future__ import annotations

import json
from datetime import date, datetime
from typing import Any

from flask import jsonify, request

from ..db import get_db
from . import bp
from .common import (
    ApiError,
    current_user,
    from_minute,
    hours_label,
    now,
    opening_hours,
    parse_day,
    query_flag,
    slot_length,
    to_minute,
)

SETUPS = ("single", "triple", "vr")


def _active_bookings(rig_ids: list[int], day: date) -> dict[int, list[dict[str, Any]]]:
    """Booked or checked-in sessions that touch the day's opening hours, per rig."""
    by_rig: dict[int, list[dict[str, Any]]] = {rig_id: [] for rig_id in rig_ids}
    if not rig_ids:
        return by_rig
    opening, closing = opening_hours(day)
    marks = ",".join("?" for _ in rig_ids)
    rows = get_db().execute(
        f"SELECT rig_id, user_id, start_time, end_time FROM bookings"
        f" WHERE rig_id IN ({marks}) AND status IN ('booked', 'checked_in')"
        f" AND start_time < ? AND end_time > ?",
        (*rig_ids, to_minute(closing), to_minute(opening)),
    ).fetchall()
    for row in rows:
        by_rig[row["rig_id"]].append(
            {
                "user_id": row["user_id"],
                "start": from_minute(row["start_time"]),
                "end": from_minute(row["end_time"]),
            }
        )
    return by_rig


def _slot_strip(rig: Any, day: date, bookings: list[dict[str, Any]], viewer_id: int | None, at: datetime):
    """Half-hour slots across opening hours, each free, taken, mine, past or closed."""
    opening, closing = opening_hours(day)
    step = slot_length()
    slots = []
    start = opening
    while start + step <= closing:
        end = start + step
        if rig["status"] != "active":
            state = "closed"
        elif start <= at:
            state = "past"
        else:
            state = "free"
            for booking in bookings:
                if booking["start"] < end and booking["end"] > start:
                    state = "mine" if booking["user_id"] == viewer_id else "taken"
                    break
        slots.append({"start": start.strftime("%H:%M"), "end": end.strftime("%H:%M"), "state": state})
        start = end
    return slots


def _rig_json(rig: Any, day: date, bookings: list[dict[str, Any]], viewer_id: int | None, at: datetime):
    slots = _slot_strip(rig, day, bookings, viewer_id, at)
    return {
        "id": rig["id"],
        "name": rig["name"],
        "setup_type": rig["setup_type"],
        "has_vr": bool(rig["has_vr"]),
        "screens": rig["screens"],
        "spec": rig["spec"],
        "status": rig["status"],
        "free_slots": sum(1 for slot in slots if slot["state"] == "free"),
        "slots": slots,
    }


def _day_meta(day: date) -> dict[str, Any]:
    opening, closing = hours_label()
    return {
        "date": day.isoformat(),
        "opening": opening,
        "closing": closing,
        "slot_minutes": int(slot_length().total_seconds() // 60),
    }


@bp.get("/rigs")
def list_rigs():
    setup = request.args.get("setup") or None
    if setup is not None and setup not in SETUPS:
        raise ApiError(400, "Setup must be single, triple or vr.", "setup")
    vr_only = query_flag("vr")
    day = parse_day(request.args.get("date"))

    rigs = get_db().execute(
        "SELECT * FROM rigs WHERE (? IS NULL OR setup_type = ?) AND (? = 0 OR has_vr = 1) ORDER BY id",
        (setup, setup, int(vr_only)),
    ).fetchall()
    bookings = _active_bookings([rig["id"] for rig in rigs], day)
    user = current_user()
    viewer_id = user["id"] if user else None
    at = now()

    return jsonify(
        **_day_meta(day),
        filters={"setup": setup, "vr": vr_only},
        rigs=[_rig_json(rig, day, bookings[rig["id"]], viewer_id, at) for rig in rigs],
    )


@bp.get("/rigs/<int:rig_id>")
def get_rig(rig_id: int):
    day = parse_day(request.args.get("date"))
    rig = get_db().execute("SELECT * FROM rigs WHERE id = ?", (rig_id,)).fetchone()
    if rig is None:
        raise ApiError(404, "Rig not found.")
    user = current_user()
    bookings = _active_bookings([rig_id], day)[rig_id]
    return jsonify(**_day_meta(day), rig=_rig_json(rig, day, bookings, user["id"] if user else None, now()))


@bp.get("/tracks")
def list_tracks():
    rows = get_db().execute("SELECT id, name, country, length_km FROM tracks ORDER BY id").fetchall()
    return jsonify(tracks=[dict(row) for row in rows])


@bp.get("/cars")
def list_cars():
    rows = get_db().execute("SELECT id, name, class, model_path, palette FROM cars ORDER BY id").fetchall()
    cars = []
    for row in rows:
        car = dict(row)
        car["palette"] = json.loads(row["palette"]) if row["palette"] else []
        cars.append(car)
    return jsonify(cars=cars)
