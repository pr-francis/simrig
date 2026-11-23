"""Flask application factory for SimRig.

Development:  python -m flask --app backend.app run  (Vite proxies /api here)
Demo:         npm --prefix frontend run build, then the same command serves
              frontend/dist and /api from one origin.
"""

from __future__ import annotations

import os
import secrets
from datetime import datetime
from pathlib import Path
from typing import Any, Mapping

from flask import Flask, abort, jsonify, request, send_from_directory
from werkzeug.exceptions import HTTPException
from werkzeug.routing import PathConverter
from werkzeug.security import safe_join

from . import db
from .api import IdConverter, bp as api_bp
from .api.common import ApiError

REPO_ROOT = Path(__file__).resolve().parent.parent

# Same-origin only. 'wasm-unsafe-eval' lets the bundled meshopt decoder compile its
# WebAssembly; blob: covers textures that three.js unpacks from the .glb.
CONTENT_SECURITY_POLICY = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self' 'wasm-unsafe-eval'",
        "style-src 'self'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self' blob: data:",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ]
)

API_ERROR_TEXT = {
    400: "Bad request.",
    404: "Not found.",
    405: "Method not allowed.",
    413: "Request body too large.",
    500: "Something went wrong on the server.",
}

BUILD_MISSING_HTML = """<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>SimRig: build missing</title></head>
<body style="font-family: system-ui, sans-serif; background: #0b0c0f; color: #e8e8e8; padding: 2rem">
<h1>The front end has not been built yet</h1>
<p>Run <code>npm --prefix frontend install</code> once, then
<code>npm --prefix frontend run build</code>, and reload this page.</p>
<p>For development, run <code>npm --prefix frontend run dev</code> and open the address Vite prints.</p>
</body></html>"""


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


def _is_api(path: str) -> bool:
    return path == "/api" or path.startswith("/api/")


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
    app.url_map.converters["id"] = IdConverter  # before the blueprint adds its routes
    app.register_blueprint(api_bp)
    _register_errors(app)
    _register_headers(app)
    _register_frontend(app)

    if not Path(app.config["DATABASE"]).exists():
        with app.app_context():
            db.init_db(demo=app.config["SEED_DEMO_BOOKINGS"])

    return app


def _register_errors(app: Flask) -> None:
    @app.errorhandler(ApiError)
    def api_error(error: ApiError):
        return error.response()

    @app.errorhandler(HTTPException)
    def http_error(error: HTTPException):
        if _is_api(request.path):
            return jsonify(error=API_ERROR_TEXT.get(error.code, error.name)), error.code
        return error

    @app.errorhandler(500)
    def server_error(error):
        if _is_api(request.path):
            return jsonify(error=API_ERROR_TEXT[500]), 500
        return "Internal server error", 500


def _register_headers(app: Flask) -> None:
    @app.after_request
    def security_headers(response):
        headers = response.headers
        headers.setdefault("X-Content-Type-Options", "nosniff")
        headers.setdefault("Referrer-Policy", "same-origin")
        headers.setdefault("X-Frame-Options", "DENY")
        headers.setdefault("Content-Security-Policy", CONTENT_SECURITY_POLICY)
        if _is_api(request.path):
            headers["Cache-Control"] = "no-store"
        return response


class PagePath(PathConverter):
    """Any path except /api and below, so unknown API URLs are a JSON 404 for every
    method instead of matching the GET-only page route (which would answer 405)."""

    regex = r"(?!api(?:/|$))[^/].*?"


def _register_frontend(app: Flask) -> None:
    """Serve frontend/dist: real files as they are, every other path gets index.html."""
    app.url_map.converters["page"] = PagePath

    @app.get("/", defaults={"path": ""})
    @app.get("/<page:path>")
    def frontend(path: str):
        dist = app.config["FRONTEND_DIST"]
        if not os.path.isfile(os.path.join(dist, "index.html")):
            return BUILD_MISSING_HTML, 503, {"Content-Type": "text/html; charset=utf-8"}

        if path:
            file_path = safe_join(dist, path)
            if file_path is not None and os.path.isfile(file_path):
                response = send_from_directory(dist, path)
                if path.startswith("assets/"):
                    # Vite puts a content hash in these names, so they never change.
                    response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
                elif path == "index.html":
                    response.headers["Cache-Control"] = "no-cache"
                else:
                    response.headers["Cache-Control"] = "public, max-age=3600"
                return response
            if path.startswith("assets/") or "." in path.rsplit("/", 1)[-1]:
                abort(404)  # a missing file, not a client-side route

        response = send_from_directory(dist, "index.html")
        response.headers["Cache-Control"] = "no-cache"
        return response
