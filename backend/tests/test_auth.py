"""Accounts and sessions: two roles, and the role always comes from the server."""

from backend.tests.helpers import PLAYER_ID, STAFF_ID, query


def test_login_with_valid_credentials_starts_a_session(client):
    res = client.post("/api/login", json={"email": "player@simrig.test", "password": "simrig-player"})

    assert res.status_code == 200
    assert res.get_json()["user"] == {
        "id": PLAYER_ID,
        "name": "Demo Player",
        "email": "player@simrig.test",
        "role": "player",
    }
    assert client.get("/api/me").get_json()["user"]["id"] == PLAYER_ID


def test_login_email_is_case_insensitive(client):
    res = client.post("/api/login", json={"email": "Staff@SimRig.test", "password": "simrig-staff"})

    assert res.status_code == 200
    assert res.get_json()["user"]["role"] == "staff"


def test_login_with_wrong_password_returns_401_and_no_session(client):
    res = client.post("/api/login", json={"email": "player@simrig.test", "password": "wrong-password"})

    assert res.status_code == 401
    assert "error" in res.get_json()
    assert client.get("/api/me").get_json() == {"user": None}


def test_demo_drivers_cannot_log_in(client):
    res = client.post("/api/login", json={"email": "omar.hassan@simrig.test", "password": "!"})

    assert res.status_code == 401


def test_login_without_fields_returns_400(client):
    assert client.post("/api/login", json={"email": "player@simrig.test"}).status_code == 400
    assert client.post("/api/login", data="email=x", content_type="text/plain").status_code == 400


def test_me_is_null_when_logged_out(client):
    res = client.get("/api/me")

    assert res.status_code == 200
    assert res.get_json() == {"user": None}


def test_logout_ends_the_session(client):
    client.post("/api/login", json={"email": "staff@simrig.test", "password": "simrig-staff"})

    res = client.post("/api/logout")

    assert res.status_code == 204
    assert client.get("/api/me").get_json() == {"user": None}


def test_register_creates_a_player_and_logs_them_in(app, client):
    res = client.post(
        "/api/register",
        json={"name": "  Lina Farouk ", "email": "Lina@Example.com", "password": "fast-laps-only"},
    )

    assert res.status_code == 201
    user = res.get_json()["user"]
    assert user["name"] == "Lina Farouk"
    assert user["email"] == "lina@example.com"
    assert user["role"] == "player"
    assert client.get("/api/me").get_json()["user"]["id"] == user["id"]
    row = query(app, "SELECT password_hash, role FROM users WHERE id = ?", user["id"])[0]
    assert row["role"] == "player"
    assert row["password_hash"] != "fast-laps-only"
    assert row["password_hash"].startswith("pbkdf2:sha256:")


def test_register_ignores_a_role_sent_by_the_client(app, client):
    res = client.post(
        "/api/register",
        json={"name": "Sneaky", "email": "sneaky@example.com", "password": "long-enough", "role": "staff"},
    )

    assert res.status_code == 201
    assert res.get_json()["user"]["role"] == "player"
    assert query(app, "SELECT role FROM users WHERE email = 'sneaky@example.com'")[0]["role"] == "player"


def test_register_rejects_a_duplicate_email_with_409(app, client):
    before = query(app, "SELECT COUNT(*) AS n FROM users")[0]["n"]

    res = client.post(
        "/api/register",
        json={"name": "Copy", "email": "PLAYER@simrig.test", "password": "long-enough"},
    )

    assert res.status_code == 409
    assert query(app, "SELECT COUNT(*) AS n FROM users")[0]["n"] == before


def test_register_validates_fields_with_400(app, client):
    before = query(app, "SELECT COUNT(*) AS n FROM users")[0]["n"]
    bad_bodies = [
        {"name": "A", "email": "a@example.com", "password": "long-enough"},
        {"name": "Valid Name", "email": "not-an-email", "password": "long-enough"},
        {"name": "Valid Name", "email": "b@example.com", "password": "short"},
        {"name": "Valid Name", "email": "c@example.com"},
        {"name": 123, "email": "d@example.com", "password": "long-enough"},
    ]
    for body in bad_bodies:
        res = client.post("/api/register", json=body)
        assert res.status_code == 400, body
        assert res.get_json()["error"]

    assert query(app, "SELECT COUNT(*) AS n FROM users")[0]["n"] == before


def test_session_cookie_is_http_only_and_same_site(client):
    res = client.post("/api/login", json={"email": "staff@simrig.test", "password": "simrig-staff"})

    cookie = res.headers.get("Set-Cookie", "")
    assert "HttpOnly" in cookie
    assert "SameSite=Lax" in cookie


def test_role_is_read_from_the_database_not_the_cookie(app, client):
    """A staff member demoted in the database loses staff rights on the next request."""
    client.post("/api/login", json={"email": "staff@simrig.test", "password": "simrig-staff"})
    import sqlite3

    conn = sqlite3.connect(app.config["DATABASE"])
    conn.execute("UPDATE users SET role = 'player' WHERE id = ?", (STAFF_ID,))
    conn.commit()
    conn.close()

    assert client.get("/api/me").get_json()["user"]["role"] == "player"
    assert client.patch("/api/bookings/1", json={"status": "completed"}).status_code == 403
