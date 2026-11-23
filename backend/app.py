"""Flask application factory for SimRig.

Development:  flask --app backend.app run            (Vite proxies /api here)
Demo:         npm --prefix frontend run build, then the same command serves
              frontend/dist and /api from one origin.
"""

from __future__ import annotations

import os
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any, Mapping

from flask import Flask

from . import db

REPO_ROOT = Path(__file__).resolve().parent.parent


def _local_now() -> datetime:
    """The lab's wall-clock time (the machine running the server)."""
    return datetime.now().replace(microsecond=0)


def _load_secret_key(instance_path: Path) -> str:
    """Use SIMRIG_SECRET_KEY if set, otherwise a random key kept in instance/.

    The key never lives in the repository, and keeping it in instance/ means
    sessions survive a server restart.
    """
    from_env = os.environ.get("SIMRIG_SECRET_KEY")
    if from_env:
        return from_env
    key_file = instance_path / "secret_key"
    if not key_file.exists():
        key_file.write_text(secrets.token_hex(32), encoding="utf-8")
        try:
            key_file.chmod(0o600)
        except OSError:  # pragma: no cover - Windows ignores POSIX modes
            pass
    return key_file.read_text(encoding="utf-8").strip()


def create_app(test_config: Mapping[str, Any] | None = None) -> Flask:
    app = Flask(__name__, instance_path=str(REPO_ROOT / "instance"), static_folder=None)
    app.config.from_mapping(
        DATABASE=str(Path(app.instance_path) / "simrig.sqlite"),
        FRONTEND_DIST=str(REPO_ROOT / "frontend" / "dist"),
        CLOCK=_local_now,
        OPENING_HOUR=10,
        CLOSING_HOUR=22,
        SLOT_MINUTES=30,
        SEED_DEMO_BOOKINGS=True,
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SAMESITE="Lax",
        MAX_CONTENT_LENGTH=64 * 1024,
    )
    if test_config:
        app.config.update(test_config)

    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    if not app.config.get("SECRET_KEY"):
        app.config["SECRET_KEY"] = _load_secret_key(Path(app.instance_path))
    app.json.sort_keys = False  # keep fields in the order the API builds them

    db.init_app(app)

    if not Path(app.config["DATABASE"]).exists():
        with app.app_context():
            db.init_db(demo=app.config["SEED_DEMO_BOOKINGS"])

    return app
