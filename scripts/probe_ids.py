"""Send malformed ids and dates to one checkout of SimRig and print each response.

Used for the before/after record in docs/evidence/quality/defect-oversized-ids.md.
It builds a throwaway database in a temporary folder, so it never touches
instance/simrig.sqlite.

    git worktree add /tmp/before 7704eb2        # the commit before the fix
    python scripts/probe_ids.py /tmp/before     # before
    python scripts/probe_ids.py .               # after
    git worktree remove /tmp/before
"""

from __future__ import annotations

import json
import os
import sys
import tempfile
from datetime import datetime

CASES = [
    ("POST", "/api/bookings", {"rig_id": 2**63, "start": "2026-11-24T18:00", "duration_minutes": 60}),
    ("GET", "/api/bookings/99999999999999999999", None),
    ("GET", "/api/leaderboard?track=99999999999999999999&car=1", None),
    ("GET", "/api/leaderboard?track=١&car=1", None),  # Arabic-Indic digit one
    ("POST", "/api/bookings", {"rig_id": 5, "start": "٢٠٢٦-11-24T18:00", "duration_minutes": 60}),
    ("POST", "/api/no-such-route", {}),
]


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    sys.path.insert(0, os.path.abspath(sys.argv[1]))
    from backend.app import create_app
    from backend.db import init_db

    folder = tempfile.mkdtemp()
    app = create_app(
        {
            "TESTING": True,
            "DATABASE": os.path.join(folder, "probe.sqlite"),
            "CLOCK": lambda: datetime(2026, 11, 23, 9, 0),
            "SECRET_KEY": "probe",
            "SEED_DEMO_BOOKINGS": False,
            "FRONTEND_DIST": folder,
        }
    )
    app.config["PROPAGATE_EXCEPTIONS"] = False  # report a crash as the 500 a browser would get
    with app.app_context():
        init_db()

    client = app.test_client()
    with client.session_transaction() as session:
        session["user_id"] = 2  # the demo player
    for method, url, body in CASES:
        res = client.open(url, method=method, json=body) if body is not None else client.open(url, method=method)
        text = json.dumps(res.get_json(), ensure_ascii=False)
        sent = f" {json.dumps(body, ensure_ascii=False)}" if body else ""
        print(f"{method} {url}{sent}\n  -> {res.status_code} {text[:100]}{'...' if len(text) > 100 else ''}")


if __name__ == "__main__":
    main()
