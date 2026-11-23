"""J1 Browse: rigs filtered by setup and VR support, with a free-slot strip per day."""

from datetime import datetime

from backend.tests.helpers import (
    OTHER_PLAYER_ID,
    PLAYER_ID,
    RIG_MAINTENANCE,
    RIG_VR,
    TODAY,
    TOMORROW,
    book,
    login,
)


def slot_states(rig):
    return {slot["start"]: slot["state"] for slot in rig["slots"]}


def test_setup_filter_returns_only_matching_rigs(client):
    res = client.get(f"/api/rigs?setup=vr&date={TOMORROW}")

    assert res.status_code == 200
    body = res.get_json()
    assert body["date"] == TOMORROW
    assert [rig["name"] for rig in body["rigs"]] == ["Ascari", "Casino"]
    assert all(rig["setup_type"] == "vr" for rig in body["rigs"])


def test_vr_filter_returns_every_rig_with_a_headset(client):
    body = client.get(f"/api/rigs?vr=1&date={TOMORROW}").get_json()

    assert [rig["id"] for rig in body["rigs"]] == [4, 5, 6]
    assert all(rig["has_vr"] is True for rig in body["rigs"])


def test_filters_combine(client):
    body = client.get(f"/api/rigs?setup=triple&vr=1&date={TOMORROW}").get_json()

    assert [rig["name"] for rig in body["rigs"]] == ["130R"]


def test_filter_with_no_match_returns_an_empty_list(client):
    res = client.get(f"/api/rigs?setup=single&vr=1&date={TOMORROW}")

    assert res.status_code == 200
    assert res.get_json()["rigs"] == []


def test_without_filters_all_six_rigs_are_listed(client):
    body = client.get(f"/api/rigs?date={TOMORROW}").get_json()

    assert [rig["id"] for rig in body["rigs"]] == [1, 2, 3, 4, 5, 6]


def test_date_defaults_to_today(client):
    assert client.get("/api/rigs").get_json()["date"] == TODAY


def test_invalid_filters_return_400(client):
    for qs in ("setup=quad", "date=2026-13-01", "date=tomorrow", "vr=maybe", "date=24-11-2026"):
        res = client.get(f"/api/rigs?{qs}")
        assert res.status_code == 400, qs
        assert res.get_json()["error"]


def test_slot_strip_covers_opening_hours_in_half_hours(client):
    body = client.get(f"/api/rigs?setup=vr&date={TOMORROW}").get_json()
    rig = body["rigs"][0]

    assert (body["opening"], body["closing"], body["slot_minutes"]) == ("10:00", "22:00", 30)
    assert len(rig["slots"]) == 24
    assert rig["slots"][0] == {"start": "10:00", "end": "10:30", "state": "free"}
    assert rig["slots"][-1] == {"start": "21:30", "end": "22:00", "state": "free"}
    assert rig["free_slots"] == 24


def test_another_players_booking_shows_as_taken(client):
    login(client, OTHER_PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 60).status_code == 201
    client.post("/api/logout")

    rig = client.get(f"/api/rigs?setup=vr&date={TOMORROW}").get_json()["rigs"][0]

    states = slot_states(rig)
    assert states["17:30"] == "free"
    assert states["18:00"] == "taken"
    assert states["18:30"] == "taken"
    assert states["19:00"] == "free"
    assert rig["free_slots"] == 22


def test_your_own_booking_shows_as_mine(client):
    login(client, PLAYER_ID)
    assert book(client, RIG_VR, f"{TOMORROW}T18:00", 90).status_code == 201

    rig = client.get(f"/api/rigs?setup=vr&date={TOMORROW}").get_json()["rigs"][0]

    states = slot_states(rig)
    assert [states[t] for t in ("18:00", "18:30", "19:00", "19:30")] == ["mine", "mine", "mine", "free"]


def test_cancelled_booking_frees_its_slots(client):
    login(client, PLAYER_ID)
    booking = book(client, RIG_VR, f"{TOMORROW}T18:00", 60).get_json()
    assert client.delete(f"/api/bookings/{booking['id']}").status_code == 200

    rig = client.get(f"/api/rigs?setup=vr&date={TOMORROW}").get_json()["rigs"][0]

    assert slot_states(rig)["18:00"] == "free"


def test_slots_that_already_started_today_are_past(client, clock):
    clock.now = datetime(2026, 11, 23, 14, 10)

    rig = client.get(f"/api/rigs?setup=vr&date={TODAY}").get_json()["rigs"][0]

    states = slot_states(rig)
    assert states["10:00"] == "past"
    assert states["14:00"] == "past"
    assert states["14:30"] == "free"
    assert rig["free_slots"] == 15


def test_maintenance_rig_is_listed_with_closed_slots(client):
    rigs = client.get(f"/api/rigs?setup=single&date={TOMORROW}").get_json()["rigs"]
    copse = next(rig for rig in rigs if rig["id"] == RIG_MAINTENANCE)

    assert copse["status"] == "maintenance"
    assert set(slot_states(copse).values()) == {"closed"}
    assert copse["free_slots"] == 0


def test_single_rig_endpoint_returns_its_slot_strip(client):
    res = client.get(f"/api/rigs/{RIG_VR}?date={TOMORROW}")

    assert res.status_code == 200
    body = res.get_json()
    assert body["date"] == TOMORROW
    assert body["rig"]["name"] == "Ascari"
    assert len(body["rig"]["slots"]) == 24


def test_unknown_rig_returns_404(client):
    res = client.get("/api/rigs/99")

    assert res.status_code == 404
    assert res.get_json()["error"]


def test_tracks_are_listed(client):
    res = client.get("/api/tracks")

    assert res.status_code == 200
    assert [t["name"] for t in res.get_json()["tracks"]] == ["Monza", "Spa-Francorchamps", "Suzuka"]


def test_cars_are_listed_with_class_model_and_palette(client):
    cars = client.get("/api/cars").get_json()["cars"]

    assert [c["name"] for c in cars] == ["Porsche Carrera GT", "Pagani Zonda F", "BMW M3 GTR", "Lamborghini Countach"]
    # The class picks the built-in design a car falls back to when its model file fails.
    assert [c["class"] for c in cars] == ["GT", "Road", "GT", "Road"]
    # A model file is named as the browser fetches it, never as a path on disk.
    for car in cars:
        path = car["model_path"]
        assert path is None or path.startswith("/models/"), f"{car['name']}: model_path {path!r} must start with /models/"
    # A NULL palette comes back as an empty list: the model keeps its own paint.
    assert all(isinstance(c["palette"], list) for c in cars)
