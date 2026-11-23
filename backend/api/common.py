"""Helpers shared by every API module: errors, parsing, the clock and the session user."""

from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta
from typing import Any

from flask import current_app, g, jsonify, request, session

from ..db import get_db

MINUTE_FORMAT = "%Y-%m-%dT%H:%M"
STAMP_FORMAT = "%Y-%m-%dT%H:%M:%S"
MAX_DB_INT = 2**63 - 1  # SQLite integers are 64-bit; bigger ids cannot exist
# re.ASCII: \d must mean 0-9 only, not every digit in Unicode
_DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}", re.ASCII)
_START_RE = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}", re.ASCII)
_ID_RE = re.compile(r"[0-9]{1,19}")


class ApiError(Exception):
    """Raised anywhere in a request to send {"error": ...} with a status code."""

    def __init__(self, status: int, message: str, field: str | None = None) -> None:
        super().__init__(message)
        self.status = status
        self.message = message
        self.field = field

    def response(self):
        body: dict[str, Any] = {"error": self.message}
        if self.field:
            body["field"] = self.field
        return jsonify(body), self.status


# --- Time ---------------------------------------------------------------------


def now() -> datetime:
    """Current lab time. Tests swap the clock through app.config["CLOCK"]."""
    return current_app.config["CLOCK"]()


def to_minute(value: datetime) -> str:
    return value.strftime(MINUTE_FORMAT)


def to_stamp(value: datetime) -> str:
    return value.strftime(STAMP_FORMAT)


def from_minute(value: str) -> datetime:
    return datetime.strptime(value, MINUTE_FORMAT)


def opening_hours(day: date) -> tuple[datetime, datetime]:
    cfg = current_app.config
    return (
        datetime.combine(day, time(cfg["OPENING_HOUR"])),
        datetime.combine(day, time(cfg["CLOSING_HOUR"])),
    )


def slot_length() -> timedelta:
    return timedelta(minutes=current_app.config["SLOT_MINUTES"])


def hours_label() -> tuple[str, str]:
    cfg = current_app.config
    return f"{cfg['OPENING_HOUR']:02d}:00", f"{cfg['CLOSING_HOUR']:02d}:00"


# --- Parsing ------------------------------------------------------------------


def parse_day(value: str | None, field: str = "date") -> date:
    """YYYY-MM-DD from a query string; missing or empty means today."""
    if value is None or value == "":
        return now().date()
    if not _DATE_RE.fullmatch(value):
        raise ApiError(400, "Dates must look like YYYY-MM-DD.", field)
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ApiError(400, f"{value} is not a real calendar date.", field) from None


def parse_start(value: Any, field: str = "start") -> datetime:
    """A booking start, 'YYYY-MM-DDTHH:MM' in lab time."""
    if not isinstance(value, str) or not _START_RE.fullmatch(value):
        raise ApiError(400, "Start time must look like YYYY-MM-DDTHH:MM.", field)
    try:
        return datetime.strptime(value, MINUTE_FORMAT)
    except ValueError:
        raise ApiError(400, f"{value} is not a real date and time.", field) from None


def is_int(value: Any) -> bool:
    """True for JSON integers only. bool is a subclass of int in Python, so exclude it."""
    return isinstance(value, int) and not isinstance(value, bool)


def is_id(value: Any) -> bool:
    """A JSON integer that could be a row id: positive and within SQLite's range."""
    return is_int(value) and 1 <= value <= MAX_DB_INT


def json_body() -> dict[str, Any]:
    """The request's JSON object, or 400.

    Requiring application/json also blocks cross-site form posts, which can
    only send form encodings or plain text.
    """
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise ApiError(400, "Send the request body as a JSON object.")
    return data


def query_flag(name: str) -> bool:
    raw = request.args.get(name, "").strip().lower()
    if raw in ("", "0", "false", "no"):
        return False
    if raw in ("1", "true", "yes"):
        return True
    raise ApiError(400, f"{name} must be 1 or 0.", name)


def query_id(name: str) -> int:
    raw = request.args.get(name, "")
    if not _ID_RE.fullmatch(raw) or not 1 <= int(raw) <= MAX_DB_INT:
        raise ApiError(400, f"Choose a {name}.", name)
    return int(raw)


# --- Session user -------------------------------------------------------------


def current_user() -> dict[str, Any] | None:
    """The logged-in user, loaded from the database on every request.

    The session cookie only carries the user id (signed with SECRET_KEY), so
    the role always comes from the database and never from the client.
    """
    if "user" not in g:
        user_id = session.get("user_id")
        row = None
        if is_int(user_id):
            row = get_db().execute(
                "SELECT id, name, email, role FROM users WHERE id = ?", (user_id,)
            ).fetchone()
        g.user = dict(row) if row else None
    return g.user


def require_user() -> dict[str, Any]:
    user = current_user()
    if user is None:
        raise ApiError(401, "Log in to continue.")
    return user


def require_staff() -> dict[str, Any]:
    user = require_user()
    if user["role"] != "staff":
        raise ApiError(403, "Only staff accounts can do this.")
    return user
