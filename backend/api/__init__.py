"""The JSON API under /api. Each module registers its routes on this blueprint."""

from flask import Blueprint

bp = Blueprint("api", __name__, url_prefix="/api")

from . import auth, bookings, catalog, leaderboard  # noqa: E402,F401  (route registration)
