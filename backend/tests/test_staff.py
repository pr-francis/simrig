"""J3 Update: staff progress bookings in a fixed order and record lap times."""

import pytest

from backend.tests.helpers import (
    CONCEPT,
    FORMULA,
    MONZA,
    OTHER_PLAYER_ID,
    PLAYER_ID,
    RIG_SINGLE,
    RIG_VR,
    STAFF_ID,
    TOMORROW,
    book,
    login,
    query,
)


@pytest.fixture
def booking_id(client):
    """A booked session for the demo player tomorrow at 18:00 on the VR rig."""
    login(client, PLAYER_ID)
    res = book(client, RIG_VR, f"{TOMORROW}T18:00", 60)
    assert res.status_code == 201
    return res.get_json()["id"]


def status_of(app, booking_id):
    return query(app, "SELECT status FROM bookings WHERE id = ?", booking_id)[0]["status"]


def lap_count(app, booking_id):
    return query(app, "SELECT COUNT(*) AS n FROM lap_times WHERE booking_id = ?", booking_id)[0]["n"]


def patch(client, booking_id, status):
    return client.patch(f"/api/bookings/{booking_id}", json={"status": status})


def add_lap(client, booking_id, lap_ms=84250, track_id=MONZA, car_id=FORMULA):
    return client.post(
        f"/api/bookings/{booking_id}/laps",
        json={"track_id": track_id, "car_id": car_id, "lap_ms": lap_ms},
    )


# --- The day's bookings ------------------------------------------------------------


def test_staff_see_every_booking_for_the_chosen_day(client, booking_id):
    login(client, OTHER_PLAYER_ID)
    other = book(client, RIG_SINGLE, f"{TOMORROW}T12:00", 60).get_json()["id"]
    book(client, RIG_SINGLE, "2026-11-25T12:00", 60)
    login(client, STAFF_ID)

    res = client.get(f"/api/bookings?date={TOMORROW}")

    assert res.status_code == 200
    body = res.get_json()
    assert body["date"] == TOMORROW
    assert [b["id"] for b in body["bookings"]] == [other, booking_id]  # ordered by start time
    assert body["bookings"][1]["user"] == {"id": PLAYER_ID, "name": "Demo Player"}


def test_staff_day_list_rejects_a_bad_date(client):
    login(client, STAFF_ID)

    assert client.get("/api/bookings?date=24/11/2026").status_code == 400


# --- PATCH status --------------------------------------------------------------------


def test_staff_check_in_returns_200_and_updates_the_row(app, client, booking_id):
    login(client, STAFF_ID)

    res = patch(client, booking_id, "checked_in")

    assert res.status_code == 200
    assert res.get_json()["status"] == "checked_in"
    assert status_of(app, booking_id) == "checked_in"


def test_player_sending_the_staff_patch_gets_403_and_nothing_changes(app, client, booking_id):
    login(client, PLAYER_ID)

    res = patch(client, booking_id, "checked_in")

    assert res.status_code == 403
    assert res.get_json()["error"]
    assert status_of(app, booking_id) == "booked"


def test_role_in_the_request_body_is_ignored(app, client, booking_id):
    login(client, PLAYER_ID)

    res = client.patch(f"/api/bookings/{booking_id}", json={"status": "checked_in", "role": "staff"})

    assert res.status_code == 403
    assert status_of(app, booking_id) == "booked"


def test_patch_requires_login(app, client, booking_id):
    client.post("/api/logout")

    assert patch(client, booking_id, "checked_in").status_code == 401
    assert status_of(app, booking_id) == "booked"


def test_booked_to_completed_returns_409_and_nothing_changes(app, client, booking_id):
    login(client, STAFF_ID)

    res = patch(client, booking_id, "completed")

    assert res.status_code == 409
    assert "checked in" in res.get_json()["error"].lower()
    assert status_of(app, booking_id) == "booked"


def test_full_progression_booked_checked_in_completed(app, client, booking_id):
    login(client, STAFF_ID)

    assert patch(client, booking_id, "checked_in").status_code == 200
    assert patch(client, booking_id, "completed").status_code == 200
    assert status_of(app, booking_id) == "completed"


def test_booked_to_no_show_is_allowed(app, client, booking_id):
    login(client, STAFF_ID)

    assert patch(client, booking_id, "no_show").status_code == 200
    assert status_of(app, booking_id) == "no_show"


@pytest.mark.parametrize(
    ("path", "target"),
    [
        (["checked_in"], "checked_in"),
        (["checked_in"], "no_show"),
        (["checked_in", "completed"], "checked_in"),
        (["checked_in", "completed"], "no_show"),
        (["no_show"], "checked_in"),
        (["no_show"], "completed"),
    ],
)
def test_illegal_transitions_return_409(app, client, booking_id, path, target):
    login(client, STAFF_ID)
    for step in path:
        assert patch(client, booking_id, step).status_code == 200

    assert patch(client, booking_id, target).status_code == 409
    assert status_of(app, booking_id) == path[-1]


def test_cancelled_booking_cannot_be_checked_in(app, client, booking_id):
    assert client.delete(f"/api/bookings/{booking_id}").status_code == 200
    login(client, STAFF_ID)

    assert patch(client, booking_id, "checked_in").status_code == 409
    assert status_of(app, booking_id) == "cancelled"


@pytest.mark.parametrize("value", ["done", "booked", "cancelled", "", None, 3])
def test_unknown_status_values_return_400(app, client, booking_id, value):
    login(client, STAFF_ID)

    res = client.patch(f"/api/bookings/{booking_id}", json={"status": value})

    assert res.status_code == 400
    assert status_of(app, booking_id) == "booked"


def test_patch_unknown_booking_returns_404(client):
    login(client, STAFF_ID)

    assert patch(client, 999, "checked_in").status_code == 404


def test_new_status_shows_on_the_players_bookings_page(client, booking_id):
    login(client, STAFF_ID)
    patch(client, booking_id, "checked_in")
    login(client, PLAYER_ID)

    bookings = client.get("/api/bookings").get_json()["bookings"]

    assert bookings[0]["status"] == "checked_in"


# --- POST laps -------------------------------------------------------------------------


def test_staff_add_a_lap_to_a_checked_in_booking(app, client, booking_id):
    login(client, STAFF_ID)
    patch(client, booking_id, "checked_in")

    res = add_lap(client, booking_id, 84250)

    assert res.status_code == 201
    lap = res.get_json()
    assert (lap["lap_ms"], lap["track"]["id"], lap["car"]["id"]) == (84250, MONZA, FORMULA)
    row = query(app, "SELECT * FROM lap_times WHERE id = ?", lap["id"])[0]
    assert (row["booking_id"], row["lap_ms"], row["recorded_by"]) == (booking_id, 84250, STAFF_ID)


def test_laps_can_be_added_after_completion(client, booking_id):
    login(client, STAFF_ID)
    patch(client, booking_id, "checked_in")
    patch(client, booking_id, "completed")

    assert add_lap(client, booking_id).status_code == 201


def test_lap_on_a_booking_that_is_not_checked_in_returns_409(app, client, booking_id):
    login(client, STAFF_ID)

    res = add_lap(client, booking_id)

    assert res.status_code == 409
    assert lap_count(app, booking_id) == 0


def test_lap_on_a_no_show_returns_409(app, client, booking_id):
    login(client, STAFF_ID)
    patch(client, booking_id, "no_show")

    assert add_lap(client, booking_id).status_code == 409
    assert lap_count(app, booking_id) == 0


def test_player_cannot_add_laps(app, client, booking_id):
    login(client, STAFF_ID)
    patch(client, booking_id, "checked_in")
    login(client, PLAYER_ID)

    assert add_lap(client, booking_id).status_code == 403
    assert lap_count(app, booking_id) == 0


@pytest.mark.parametrize(
    "body",
    [
        {"track_id": 99, "car_id": FORMULA, "lap_ms": 84250},
        {"track_id": MONZA, "car_id": 99, "lap_ms": 84250},
        {"track_id": MONZA, "car_id": FORMULA, "lap_ms": 9999},
        {"track_id": MONZA, "car_id": FORMULA, "lap_ms": 900001},
        {"track_id": MONZA, "car_id": FORMULA, "lap_ms": "1:24.250"},
        {"track_id": MONZA, "car_id": FORMULA, "lap_ms": 84250.5},
        {"track_id": MONZA, "car_id": FORMULA},
        {"car_id": CONCEPT, "lap_ms": 84250},
    ],
)
def test_invalid_laps_return_400(app, client, booking_id, body):
    login(client, STAFF_ID)
    patch(client, booking_id, "checked_in")

    res = client.post(f"/api/bookings/{booking_id}/laps", json=body)

    assert res.status_code == 400
    assert lap_count(app, booking_id) == 0


def test_lap_for_unknown_booking_returns_404(client):
    login(client, STAFF_ID)

    assert add_lap(client, 999).status_code == 404


def test_laps_appear_with_the_booking(client, booking_id):
    login(client, STAFF_ID)
    patch(client, booking_id, "checked_in")
    add_lap(client, booking_id, 84250)
    add_lap(client, booking_id, 83900)
    login(client, PLAYER_ID)

    booking = client.get("/api/bookings").get_json()["bookings"][0]

    assert [lap["lap_ms"] for lap in booking["laps"]] == [84250, 83900]
