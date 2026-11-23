"""Registration, login and logout. New accounts are always players."""

from __future__ import annotations

import re
from typing import Any

from flask import jsonify, session
from werkzeug.security import check_password_hash, generate_password_hash

from ..db import get_db, write_transaction
from . import bp
from .common import ApiError, current_user, json_body, now, to_stamp

PASSWORD_METHOD = "pbkdf2:sha256:600000"
_EMAIL_RE = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")
# Checked when the email is unknown, so a wrong email costs as much time as a
# wrong password and response times do not reveal which accounts exist.
_DUMMY_HASH = generate_password_hash("simrig-timing-dummy", method=PASSWORD_METHOD)


def public_user(row: Any) -> dict[str, Any]:
    return {"id": row["id"], "name": row["name"], "email": row["email"], "role": row["role"]}


def _start_session(user_id: int) -> None:
    session.clear()  # a fresh session on login prevents session fixation
    session["user_id"] = user_id


@bp.post("/register")
def register():
    data = json_body()
    name, email, password = data.get("name"), data.get("email"), data.get("password")

    if not isinstance(name, str) or not 2 <= len(name.strip()) <= 40:
        raise ApiError(400, "Name must be 2 to 40 characters.", "name")
    if not isinstance(email, str) or len(email) > 254 or not _EMAIL_RE.fullmatch(email.strip()):
        raise ApiError(400, "Enter a valid email address.", "email")
    if not isinstance(password, str) or not 8 <= len(password) <= 128:
        raise ApiError(400, "Password must be 8 to 128 characters.", "password")

    name, email = name.strip(), email.strip().lower()
    password_hash = generate_password_hash(password, method=PASSWORD_METHOD)

    with write_transaction() as db:
        if db.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise ApiError(409, "An account with that email already exists.", "email")
        cur = db.execute(
            "INSERT INTO users (name, email, password_hash, role, created_at)"
            " VALUES (?, ?, ?, 'player', ?)",
            (name, email, password_hash, to_stamp(now())),
        )
        user_id = cur.lastrowid

    _start_session(user_id)
    return jsonify(user={"id": user_id, "name": name, "email": email, "role": "player"}), 201


@bp.post("/login")
def login():
    data = json_body()
    email, password = data.get("email"), data.get("password")
    if not isinstance(email, str) or not isinstance(password, str) or not email.strip() or not password:
        raise ApiError(400, "Enter your email and password.")

    row = get_db().execute(
        "SELECT id, name, email, role, password_hash FROM users WHERE email = ?", (email.strip(),)
    ).fetchone()
    if row is None:
        check_password_hash(_DUMMY_HASH, password)
        raise ApiError(401, "Email or password is incorrect.")
    if not check_password_hash(row["password_hash"], password):
        raise ApiError(401, "Email or password is incorrect.")

    _start_session(row["id"])
    return jsonify(user=public_user(row))


@bp.post("/logout")
def logout():
    session.clear()
    return "", 204


@bp.get("/me")
def me():
    return jsonify(user=current_user())
