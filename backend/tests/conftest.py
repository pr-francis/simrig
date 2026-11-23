"""Shared fixtures. Every test gets a fresh database built from schema.sql and
seed.sql, a fixed clock and a tiny fake frontend build."""

from __future__ import annotations

from datetime import datetime

import pytest

from backend.app import create_app
from backend.tests.helpers import Clock


@pytest.fixture
def clock() -> Clock:
    return Clock(datetime(2026, 11, 23, 9, 0))  # Monday 09:00, before opening


@pytest.fixture
def app(tmp_path, clock):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text(
        "<!doctype html><html><head><title>SimRig</title></head>"
        "<body><div id=\"root\"></div></body></html>",
        encoding="utf-8",
    )
    (dist / "assets" / "app.js").write_text("console.log('simrig')", encoding="utf-8")
    return create_app(
        {
            "TESTING": True,
            "SECRET_KEY": "test-secret",
            "DATABASE": str(tmp_path / "simrig.sqlite"),
            "FRONTEND_DIST": str(dist),
            "CLOCK": clock,
            "SEED_DEMO_BOOKINGS": False,
        }
    )


@pytest.fixture
def client(app):
    return app.test_client()
