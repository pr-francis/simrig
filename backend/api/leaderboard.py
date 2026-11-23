"""Leaderboard derived from lap_times: one row per player, their best lap for a track and car."""

from __future__ import annotations

from flask import jsonify

from ..db import get_db
from . import bp
from .common import ApiError, current_user, query_id

_BOARD_SQL = """
WITH per_player AS (
    SELECT b.user_id, MIN(l.lap_ms) AS best_lap_ms, COUNT(*) AS laps
    FROM lap_times l
    JOIN bookings b ON b.id = l.booking_id
    WHERE l.track_id = :track AND l.car_id = :car
    GROUP BY b.user_id
)
SELECT p.user_id, u.name, p.best_lap_ms, p.laps,
       (SELECT MIN(l2.recorded_at)
          FROM lap_times l2 JOIN bookings b2 ON b2.id = l2.booking_id
         WHERE b2.user_id = p.user_id AND l2.track_id = :track AND l2.car_id = :car
           AND l2.lap_ms = p.best_lap_ms) AS set_at
FROM per_player p
JOIN users u ON u.id = p.user_id
ORDER BY p.best_lap_ms, set_at, u.name
"""


@bp.get("/leaderboard")
def leaderboard():
    track_id, car_id = query_id("track"), query_id("car")
    db = get_db()
    track = db.execute("SELECT id, name, country, length_km FROM tracks WHERE id = ?", (track_id,)).fetchone()
    if track is None:
        raise ApiError(400, "That track does not exist.", "track")
    car = db.execute("SELECT id, name, class FROM cars WHERE id = ?", (car_id,)).fetchone()
    if car is None:
        raise ApiError(400, "That car does not exist.", "car")

    reference = db.execute(
        "SELECT driver_code, season, lap_ms FROM reference_laps WHERE track_id = ? ORDER BY lap_ms LIMIT 1",
        (track_id,),
    ).fetchone()
    pro_ms = reference["lap_ms"] if reference else None
    viewer = current_user()
    viewer_id = viewer["id"] if viewer else None

    rows = []
    leader_ms = previous_ms = None
    for position, row in enumerate(db.execute(_BOARD_SQL, {"track": track_id, "car": car_id}), start=1):
        best = row["best_lap_ms"]
        if leader_ms is None:
            leader_ms = best
        rows.append(
            {
                "position": position,
                "user_id": row["user_id"],
                "name": row["name"],
                "best_lap_ms": best,
                "laps": row["laps"],
                "set_at": row["set_at"],
                "gap_to_leader_ms": best - leader_ms,
                "interval_ms": None if previous_ms is None else best - previous_ms,
                "gap_to_pro_ms": None if pro_ms is None else best - pro_ms,
                "is_me": row["user_id"] == viewer_id,
            }
        )
        previous_ms = best

    return jsonify(
        track=dict(track),
        car=dict(car),
        reference=dict(reference) if reference else None,
        rows=rows,
    )
