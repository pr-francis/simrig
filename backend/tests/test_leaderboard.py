"""Leaderboard: each player's best lap for a track and car, with the gap to a real pole lap."""

from backend.tests.helpers import (
    CONCEPT,
    FORMULA,
    GT3,
    MONZA,
    PLAYER_ID,
    RIG_VR,
    STAFF_ID,
    TOMORROW,
    book,
    login,
)


def board(client, track=MONZA, car=FORMULA):
    res = client.get(f"/api/leaderboard?track={track}&car={car}")
    assert res.status_code == 200
    return res.get_json()


def test_best_lap_per_player_in_order(client):
    rows = board(client)["rows"]

    # Hand-checked against seed.sql: Monza, Formula Hybrid
    assert [(r["name"], r["best_lap_ms"]) for r in rows] == [
        ("Omar Hassan", 80418),
        ("Salma Khaled", 80977),
        ("Youssef Adel", 81663),
        ("Nour Ezzat", 82340),
        ("Karim Mansour", 83118),
        ("Mariam Samir", 84506),
        ("Hana Fathy", 86874),
    ]
    assert [r["position"] for r in rows] == [1, 2, 3, 4, 5, 6, 7]
    assert rows[1]["laps"] == 3  # Salma drove three Monza laps in that car


def test_gaps_to_leader_previous_car_and_pro(client):
    body = board(client)
    rows = body["rows"]

    assert body["reference"] == {"driver_code": "VER", "season": 2025, "lap_ms": 78792}
    assert rows[0]["gap_to_leader_ms"] == 0
    assert rows[0]["interval_ms"] is None
    assert rows[1]["gap_to_leader_ms"] == 80977 - 80418
    assert rows[1]["interval_ms"] == 80977 - 80418
    assert rows[2]["interval_ms"] == 81663 - 80977
    assert rows[0]["gap_to_pro_ms"] == 80418 - 78792
    assert rows[6]["gap_to_pro_ms"] == 86874 - 78792


def test_track_and_car_are_described(client):
    body = board(client, MONZA, GT3)

    assert body["track"]["name"] == "Monza"
    assert body["car"]["name"] == "GT3"
    assert [r["best_lap_ms"] for r in body["rows"]] == [107902, 108344, 109910, 111207]


def test_board_without_laps_is_empty(client):
    body = board(client, MONZA, CONCEPT)

    assert body["rows"] == []
    assert body["reference"]["lap_ms"] == 78792


def test_new_lap_updates_the_leaderboard(client):
    login(client, PLAYER_ID)
    booking_id = book(client, RIG_VR, f"{TOMORROW}T18:00", 60).get_json()["id"]
    login(client, STAFF_ID)
    client.patch(f"/api/bookings/{booking_id}", json={"status": "checked_in"})
    client.post(
        f"/api/bookings/{booking_id}/laps",
        json={"track_id": MONZA, "car_id": FORMULA, "lap_ms": 79950},
    )

    rows = board(client)["rows"]

    assert (rows[0]["name"], rows[0]["best_lap_ms"]) == ("Demo Player", 79950)
    assert rows[1]["name"] == "Omar Hassan"
    assert len(rows) == 8


def test_is_me_marks_the_logged_in_players_row(client):
    login(client, PLAYER_ID)
    booking_id = book(client, RIG_VR, f"{TOMORROW}T18:00", 60).get_json()["id"]
    login(client, STAFF_ID)
    client.patch(f"/api/bookings/{booking_id}", json={"status": "checked_in"})
    client.post(
        f"/api/bookings/{booking_id}/laps",
        json={"track_id": MONZA, "car_id": FORMULA, "lap_ms": 90000},
    )
    login(client, PLAYER_ID)

    rows = board(client)["rows"]

    assert [r["name"] for r in rows if r["is_me"]] == ["Demo Player"]


def test_equal_times_rank_the_earlier_lap_first(app, client):
    import sqlite3

    conn = sqlite3.connect(app.config["DATABASE"])
    # Salma (user 4) matches Omar's 80418, but later than Omar set it.
    conn.execute(
        "INSERT INTO lap_times (booking_id, track_id, car_id, lap_ms, recorded_by, recorded_at)"
        " VALUES (8, 1, 1, 80418, 1, '2026-10-21T19:59:00')"
    )
    conn.commit()
    conn.close()

    rows = board(client)["rows"]

    assert [r["name"] for r in rows[:2]] == ["Omar Hassan", "Salma Khaled"]


def test_missing_or_unknown_filters_return_400(client):
    for qs in ("", "track=1", "car=1", "track=x&car=1", "track=99&car=1", "track=1&car=99"):
        res = client.get(f"/api/leaderboard?{qs}")
        assert res.status_code == 400, qs
        assert res.get_json()["error"]
