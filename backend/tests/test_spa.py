"""Flask serves the production build and the API from one origin."""

import pytest

def test_root_serves_the_built_index(client):
    # File responses are closed with `with` so the test client releases the file.
    with client.get("/") as res:
        assert res.status_code == 200
        assert res.mimetype == "text/html"
        assert b'<div id="root">' in res.data


def test_client_side_routes_fall_back_to_index(client):
    for path in ("/rigs", "/book/5", "/leaderboard", "/staff", "/bookings", "/credits", "/login"):
        with client.get(path) as res:
            assert res.status_code == 200, path
            assert b'<div id="root">' in res.data


def test_built_assets_are_served_with_long_caching(client):
    with client.get("/assets/app.js") as res:
        assert res.status_code == 200
        assert b"simrig" in res.data
        assert "immutable" in res.headers.get("Cache-Control", "")


def test_index_is_never_cached(client):
    for path in ("/", "/index.html", "/rigs"):
        with client.get(path) as res:
            assert res.headers["Cache-Control"] == "no-cache", path


def test_missing_asset_is_a_real_404_not_the_index(client):
    res = client.get("/assets/missing.js")

    assert res.status_code == 404


def test_unknown_api_route_returns_json_404(client):
    res = client.get("/api/nothing-here")

    assert res.status_code == 404
    assert res.is_json
    assert res.get_json()["error"]


@pytest.mark.parametrize("method", ["post", "put", "patch", "delete"])
def test_unknown_api_route_is_a_404_for_every_method(client, method):
    """The page route must not claim /api paths, or Werkzeug answers 405 for a missing route."""
    res = getattr(client, method)("/api/nothing-here", json={})

    assert res.status_code == 404
    assert res.is_json


def test_wrong_method_on_an_api_route_returns_json_405(client):
    res = client.put("/api/rigs")

    assert res.status_code == 405
    assert res.get_json()["error"]


def test_path_traversal_does_not_escape_the_build_folder(client):
    res = client.get("/assets/../../simrig.sqlite")

    assert res.status_code in (200, 404)
    assert b"SQLite format" not in res.data


def test_security_headers_are_set(client):
    with client.get("/") as page:
        pass
    api = client.get("/api/tracks")

    for res in (page, api):
        assert res.headers["X-Content-Type-Options"] == "nosniff"
        assert res.headers["Referrer-Policy"] == "same-origin"
        assert res.headers["X-Frame-Options"] == "DENY"
    csp = page.headers["Content-Security-Policy"]
    assert "default-src 'self'" in csp
    assert "frame-ancestors 'none'" in csp
    assert "script-src 'self'" in csp
    assert "unsafe-inline" not in csp  # no inline scripts or styles anywhere


def test_api_responses_are_not_cached(client):
    assert client.get("/api/me").headers.get("Cache-Control") == "no-store"


def test_missing_build_explains_how_to_create_it(app, client, tmp_path):
    app.config["FRONTEND_DIST"] = str(tmp_path / "does-not-exist")

    res = client.get("/rigs")

    assert res.status_code == 503
    assert b"npm --prefix frontend run build" in res.data


def test_oversized_body_returns_json_413(client):
    """MAX_CONTENT_LENGTH caps request bodies at 64 KB."""
    from backend.tests.helpers import PLAYER_ID, login

    login(client, PLAYER_ID)
    res = client.post("/api/bookings", data=b'{"pad": "' + b"x" * 70_000 + b'"}', content_type="application/json")

    assert res.status_code == 413
    assert res.get_json()["error"]
