"""Hostile or odd input gets a clean 400 or 404, never a 500."""

import pytest

from backend.tests.helpers import PLAYER_ID, RIG_VR, STAFF_ID, TOMORROW, book, login

HUGE = 10**20  # larger than SQLite's 64-bit integers


def test_huge_rig_id_in_a_booking_is_a_400(client):
    login(client, PLAYER_ID)

    res = book(client, HUGE)

    assert res.status_code == 400
    assert res.get_json()["field"] == "rig_id"


def test_huge_ids_in_a_lap_are_400(client):
    login(client, PLAYER_ID)
    booking_id = book(client, RIG_VR, f"{TOMORROW}T18:00", 60).get_json()["id"]
    login(client, STAFF_ID)
    client.patch(f"/api/bookings/{booking_id}", json={"status": "checked_in"})

    for body in ({"track_id": HUGE, "car_id": 1, "lap_ms": 84000}, {"track_id": 1, "car_id": HUGE, "lap_ms": 84000}):
        assert client.post(f"/api/bookings/{booking_id}/laps", json=body).status_code == 400


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("get", f"/api/rigs/{HUGE}"),
        ("get", f"/api/bookings/{HUGE}"),
        ("delete", f"/api/bookings/{HUGE}"),
        ("patch", f"/api/bookings/{HUGE}"),
        ("post", f"/api/bookings/{HUGE}/laps"),
    ],
)
def test_huge_ids_in_the_url_are_404(client, method, path):
    login(client, STAFF_ID if method in ("patch", "post") else PLAYER_ID)

    res = getattr(client, method)(path, json={"status": "checked_in", "track_id": 1, "car_id": 1, "lap_ms": 84000})

    assert res.status_code == 404
    assert res.is_json


@pytest.mark.parametrize("qs", [f"track={HUGE}&car=1", "track=1&car=%C2%B2", "track=%D9%A1&car=1"])
def test_odd_leaderboard_ids_are_400(client, qs):
    res = client.get(f"/api/leaderboard?{qs}")

    assert res.status_code == 400


@pytest.mark.parametrize("value", ["%D9%A2%D9%A0%D9%A2%D9%A6-11-24", "2026-11-24%0A"])
def test_dates_must_use_ascii_digits(client, value):
    assert client.get(f"/api/rigs?date={value}").status_code == 400


def test_start_must_use_ascii_digits(client):
    login(client, PLAYER_ID)

    res = client.post(
        "/api/bookings",
        json={"rig_id": RIG_VR, "start": "٢٠٢٦-11-24T18:00", "duration_minutes": 60},
    )

    assert res.status_code == 400
