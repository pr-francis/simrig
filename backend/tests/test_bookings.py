"""J2 Create: the booking form's server-side rules, persistence and cancellation."""

from datetime import datetime

import pytest

from backend.tests.helpers import (
    OTHER_PLAYER_ID,
    PLAYER_ID,
    RIG_MAINTENANCE,
    RIG_SINGLE,
    RIG_VR,
    RIG_VR_2,
    STAFF_ID,
    TOMORROW,
    book,
    count_bookings,
    login,
    query,
)


# --- 201 -------------------------------------------------------------------


def test_valid_booking_returns_201_and_stores_a_booked_row(app, client):
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, RIG_VR, f"{TOMORROW}T18:00", 60)

    assert res.status_code == 201
    body = res.get_json()
    assert body["status"] == "booked"
    assert body["start"] == f"{TOMORROW}T18:00"
    assert body["end"] == f"{TOMORROW}T19:00"
    assert body["duration_minutes"] == 60
    assert body["rig"]["id"] == RIG_VR
    assert res.headers["Location"].endswith(f"/api/bookings/{body['id']}")
    assert count_bookings(app) == before + 1
    row = query(app, "SELECT * FROM bookings WHERE id = ?", body["id"])[0]
    assert (row["user_id"], row["rig_id"], row["status"]) == (PLAYER_ID, RIG_VR, "booked")
    assert (row["start_time"], row["end_time"]) == (f"{TOMORROW}T18:00", f"{TOMORROW}T19:00")


@pytest.mark.parametrize("minutes", [30, 60, 90, 120])
def test_every_whole_slot_duration_is_accepted(client, minutes):
    login(client, PLAYER_ID)

    assert book(client, RIG_VR, f"{TOMORROW}T12:00", minutes).status_code == 201


# --- 401 / 403 ---------------------------------------------------------------


def test_booking_requires_login(app, client):
    before = count_bookings(app)

    res = book(client)

    assert res.status_code == 401
    assert count_bookings(app) == before


def test_staff_accounts_cannot_book(app, client):
    login(client, STAFF_ID)
    before = count_bookings(app)

    assert book(client).status_code == 403
    assert count_bookings(app) == before


# --- 400 ---------------------------------------------------------------------


@pytest.mark.parametrize("minutes", [0, 15, 29, 121, 150, -60])
def test_duration_outside_30_to_120_minutes_returns_400_and_saves_nothing(app, client, minutes):
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, RIG_VR, f"{TOMORROW}T18:00", minutes)

    assert res.status_code == 400
    assert res.get_json()["field"] == "duration_minutes"
    assert count_bookings(app) == before


@pytest.mark.parametrize("minutes", [31, 45, 59, 100, 119])
def test_duration_off_the_30_minute_grid_returns_400_and_saves_nothing(app, client, minutes):
    """Slots are 30 minutes, so a 45-minute session would leave half a slot nobody can book."""
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, RIG_VR, f"{TOMORROW}T18:00", minutes)

    assert res.status_code == 400
    assert res.get_json()["field"] == "duration_minutes"
    assert count_bookings(app) == before


@pytest.mark.parametrize("time", ["18:15", "18:01", "18:45", "18:59"])
def test_start_off_the_hour_or_half_hour_returns_400_and_saves_nothing(app, client, time):
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, RIG_VR, f"{TOMORROW}T{time}", 60)

    assert res.status_code == 400
    assert res.get_json()["field"] == "start"
    assert count_bookings(app) == before


@pytest.mark.parametrize(
    "body",
    [
        {"start": f"{TOMORROW}T18:00", "duration_minutes": 60},
        {"rig_id": "5", "start": f"{TOMORROW}T18:00", "duration_minutes": 60},
        {"rig_id": RIG_VR, "duration_minutes": 60},
        {"rig_id": RIG_VR, "start": "tomorrow at six", "duration_minutes": 60},
        {"rig_id": RIG_VR, "start": f"{TOMORROW} 18:00", "duration_minutes": 60},
        {"rig_id": RIG_VR, "start": f"{TOMORROW}T18:00"},
        {"rig_id": RIG_VR, "start": f"{TOMORROW}T18:00", "duration_minutes": "60"},
        {"rig_id": RIG_VR, "start": f"{TOMORROW}T18:00", "duration_minutes": 60.5},
        {"rig_id": RIG_VR, "start": f"{TOMORROW}T18:00", "duration_minutes": True},
        {"rig_id": True, "start": f"{TOMORROW}T18:00", "duration_minutes": 60},
    ],
)
def test_missing_or_malformed_fields_return_400(app, client, body):
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = client.post("/api/bookings", json=body)

    assert res.status_code == 400
    assert res.get_json()["error"]
    assert count_bookings(app) == before


def test_body_that_is_not_json_returns_400(app, client):
    """A cross-site HTML form can only send form encodings, so this also blocks CSRF."""
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = client.post("/api/bookings", data="rig_id=5", content_type="application/x-www-form-urlencoded")

    assert res.status_code == 400
    assert count_bookings(app) == before


def test_unknown_rig_returns_400(app, client):
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, 99)

    assert res.status_code == 400
    assert res.get_json()["field"] == "rig_id"
    assert count_bookings(app) == before


def test_start_in_the_past_returns_400(app, client, clock):
    clock.now = datetime(2026, 11, 24, 12, 5)
    login(client, PLAYER_ID)
    before = count_bookings(app)

    assert book(client, RIG_VR, f"{TOMORROW}T12:00", 60).status_code == 400
    assert book(client, RIG_VR, "2026-11-20T18:00", 60).status_code == 400
    assert count_bookings(app) == before


def test_start_exactly_now_is_not_in_the_future(client, clock):
    clock.now = datetime(2026, 11, 24, 12, 0)
    login(client, PLAYER_ID)

    assert book(client, RIG_VR, f"{TOMORROW}T12:00", 60).status_code == 400


@pytest.mark.parametrize(
    ("start", "minutes"),
    [(f"{TOMORROW}T09:30", 60), (f"{TOMORROW}T21:30", 60), (f"{TOMORROW}T22:00", 30), (f"{TOMORROW}T23:30", 60)],
)
def test_sessions_outside_opening_hours_return_400(app, client, start, minutes):
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, RIG_VR, start, minutes)

    assert res.status_code == 400
    assert count_bookings(app) == before


def test_session_ending_exactly_at_closing_is_allowed(client):
    login(client, PLAYER_ID)

    assert book(client, RIG_VR, f"{TOMORROW}T21:00", 60).status_code == 201


# --- 409 ---------------------------------------------------------------------


def test_rig_in_maintenance_returns_409(app, client):
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, RIG_MAINTENANCE)

    assert res.status_code == 409
    assert count_bookings(app) == before


def test_overlapping_booking_on_the_same_rig_returns_409_and_saves_nothing(app, client):
    login(client, OTHER_PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 201
    login(client, PLAYER_ID)
    before = count_bookings(app)

    res = book(client, RIG_VR, f"{TOMORROW}T18:30", 60)

    assert res.status_code == 409
    assert "overlap" in res.get_json()["error"].lower()
    assert count_bookings(app) == before


@pytest.mark.parametrize(
    ("start", "minutes"),
    [
        (f"{TOMORROW}T17:30", 60),   # ends inside the existing session
        (f"{TOMORROW}T18:30", 60),   # starts inside it
        (f"{TOMORROW}T18:00", 60),   # identical
        (f"{TOMORROW}T18:00", 30),   # inside, starting together
        (f"{TOMORROW}T17:30", 120),  # covers it
    ],
)
def test_every_kind_of_overlap_is_rejected(client, start, minutes):
    login(client, OTHER_PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 201
    login(client, PLAYER_ID)

    assert book(client, RIG_VR, start, minutes).status_code == 409


def test_back_to_back_sessions_do_not_overlap(client):
    login(client, OTHER_PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 201
    login(client, PLAYER_ID)

    assert book(client, RIG_VR, f"{TOMORROW}T19:00", 60).status_code == 201
    assert book(client, RIG_VR, f"{TOMORROW}T17:00", 60).status_code == 201


def test_same_time_on_a_different_rig_is_allowed(client):
    login(client, OTHER_PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 201
    login(client, PLAYER_ID)

    assert book(client, RIG_VR_2, f"{TOMORROW}T18:00", 60).status_code == 201


def test_checked_in_booking_still_blocks_the_rig(client):
    login(client, OTHER_PLAYER_ID)
    booking = book(client, RIG_VR, f"{TOMORROW}T18:00", 60).get_json()
    login(client, STAFF_ID)
    assert client.patch(f"/api/bookings/{booking['id']}", json={"status": "checked_in"}).status_code == 200
    login(client, PLAYER_ID)

    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 409


def test_no_show_and_cancelled_bookings_free_the_rig(client):
    login(client, OTHER_PLAYER_ID)
    first = book(client, RIG_VR, f"{TOMORROW}T18:00", 60).get_json()
    second = book(client, RIG_VR, f"{TOMORROW}T20:00", 60).get_json()
    assert client.delete(f"/api/bookings/{second['id']}").status_code == 200
    login(client, STAFF_ID)
    assert client.patch(f"/api/bookings/{first['id']}", json={"status": "no_show"}).status_code == 200
    login(client, PLAYER_ID)

    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 201
    assert book(client, RIG_VR, f"{TOMORROW}T20:00", 60).status_code == 201


def test_third_upcoming_booking_returns_409_and_saves_nothing(app, client):
    login(client, PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T12:00", 60).status_code == 201
    assert book(client, RIG_VR, f"{TOMORROW}T14:00", 60).status_code == 201
    before = count_bookings(app)

    res = book(client, RIG_VR_2, "2026-11-25T18:00", 60)

    assert res.status_code == 409
    assert "two upcoming" in res.get_json()["error"].lower()
    assert count_bookings(app) == before


def test_cancelling_one_upcoming_booking_allows_another(client):
    login(client, PLAYER_ID)
    first = book(client, RIG_VR, f"{TOMORROW}T12:00", 60).get_json()
    assert book(client, RIG_VR, f"{TOMORROW}T14:00", 60).status_code == 201
    assert client.delete(f"/api/bookings/{first['id']}").status_code == 200

    assert book(client, RIG_VR_2, "2026-11-25T18:00", 60).status_code == 201


def test_sessions_that_already_started_do_not_count_as_upcoming(client, clock):
    login(client, PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T12:00", 60).status_code == 201
    assert book(client, RIG_VR, f"{TOMORROW}T14:00", 60).status_code == 201
    clock.now = datetime(2026, 11, 24, 12, 30)  # the first session is under way

    assert book(client, RIG_VR_2, f"{TOMORROW}T18:00", 60).status_code == 201


def test_other_players_bookings_do_not_count_towards_your_limit(client):
    login(client, OTHER_PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T12:00", 60).status_code == 201
    assert book(client, RIG_VR, f"{TOMORROW}T14:00", 60).status_code == 201
    login(client, PLAYER_ID)

    assert book(client, RIG_VR_2, f"{TOMORROW}T12:00", 60).status_code == 201


# --- Reading and cancelling your own bookings ---------------------------------


def test_players_see_only_their_own_bookings(client):
    login(client, OTHER_PLAYER_ID)
    book(client, RIG_VR, f"{TOMORROW}T12:00", 60)
    login(client, PLAYER_ID)
    mine = book(client, RIG_SINGLE, f"{TOMORROW}T16:00", 60).get_json()

    res = client.get("/api/bookings")

    assert res.status_code == 200
    assert [b["id"] for b in res.get_json()["bookings"]] == [mine["id"]]


def test_listing_bookings_requires_login(client):
    assert client.get("/api/bookings").status_code == 401


def test_cancel_own_future_booking(app, client):
    login(client, PLAYER_ID)
    booking = book(client).get_json()

    res = client.delete(f"/api/bookings/{booking['id']}")

    assert res.status_code == 200
    assert res.get_json()["status"] == "cancelled"
    assert query(app, "SELECT status FROM bookings WHERE id = ?", booking["id"])[0]["status"] == "cancelled"


def test_cannot_cancel_someone_elses_booking(app, client):
    login(client, OTHER_PLAYER_ID)
    booking = book(client).get_json()
    login(client, PLAYER_ID)

    assert client.delete(f"/api/bookings/{booking['id']}").status_code == 403
    assert query(app, "SELECT status FROM bookings WHERE id = ?", booking["id"])[0]["status"] == "booked"


def test_cannot_cancel_a_session_that_already_started(app, client, clock):
    login(client, PLAYER_ID)
    booking = book(client, RIG_VR, f"{TOMORROW}T12:00", 60).get_json()
    clock.now = datetime(2026, 11, 24, 12, 10)

    assert client.delete(f"/api/bookings/{booking['id']}").status_code == 409
    assert query(app, "SELECT status FROM bookings WHERE id = ?", booking["id"])[0]["status"] == "booked"


def test_cannot_cancel_twice(client):
    login(client, PLAYER_ID)
    booking = book(client).get_json()
    assert client.delete(f"/api/bookings/{booking['id']}").status_code == 200

    assert client.delete(f"/api/bookings/{booking['id']}").status_code == 409


def test_cancel_requires_login_and_an_existing_booking(client):
    assert client.delete("/api/bookings/1").status_code == 401
    login(client, PLAYER_ID)
    assert client.delete("/api/bookings/999").status_code == 404


def test_bookings_survive_an_app_restart(app, client, clock):
    """Persistence: a new app object over the same database file still has the row."""
    from backend.app import create_app

    login(client, PLAYER_ID)
    booking = book(client, RIG_VR, f"{TOMORROW}T18:00", 60).get_json()

    restarted = create_app({**app.config, "CLOCK": clock})
    other = restarted.test_client()
    login(other, PLAYER_ID)

    assert [b["id"] for b in other.get("/api/bookings").get_json()["bookings"]] == [booking["id"]]
    login(other, OTHER_PLAYER_ID)
    assert book(other, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 409


# --- Reading one booking (the Location header target) ---------------------------


def test_owner_and_staff_can_read_a_booking(client):
    login(client, PLAYER_ID)
    booking = book(client).get_json()

    assert client.get(f"/api/bookings/{booking['id']}").get_json()["id"] == booking["id"]
    login(client, STAFF_ID)
    assert client.get(f"/api/bookings/{booking['id']}").status_code == 200


def test_other_players_cannot_read_a_booking(client):
    login(client, PLAYER_ID)
    booking = book(client).get_json()
    login(client, OTHER_PLAYER_ID)

    assert client.get(f"/api/bookings/{booking['id']}").status_code == 403


def test_reading_a_booking_requires_login_and_an_existing_id(client):
    assert client.get("/api/bookings/1").status_code == 401
    login(client, PLAYER_ID)
    assert client.get("/api/bookings/999").status_code == 404
