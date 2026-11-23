"""The JSON API under /api. Each module registers its routes on this blueprint."""

from flask import Blueprint
from werkzeug.routing import BaseConverter

bp = Blueprint("api", __name__, url_prefix="/api")


class IdConverter(BaseConverter):
    """Row ids in URLs: 1 to 18 ASCII digits, which always fits SQLite's 64-bit integers.
    Anything longer does not match any route, so it is a 404 for every method."""

    regex = r"[0-9]{1,18}"

    def to_python(self, value: str) -> int:
        return int(value)

    def to_url(self, value: int) -> str:
        return str(value)

from . import auth, bookings, catalog, leaderboard  # noqa: E402,F401  (route registration)
