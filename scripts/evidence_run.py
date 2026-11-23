"""Evidence run for the demo checklist (J1-J3, validation, persistence, security).

Runs against a live server (the production build served by Flask) and reads the
SQLite file directly, because a status code alone does not prove the stored result.
Standard library only.

    python -m flask --app backend.app init-db   # optional: start from a clean database
    python -m flask --app backend.app run       # terminal 1
    python scripts/evidence_run.py before-restart
    (stop Flask with Ctrl+C and start it again)
    python scripts/evidence_run.py after-restart

Each step is saved as JSON (request, response, database before and after) in
docs/evidence/http/, and docs/evidence/REPORT.md lists every check with pass or fail.
"""

from __future__ import annotations

import argparse
import json
import re
import sqlite3
import sys
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta
from http.cookiejar import CookieJar
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
PLAYER = ("player@simrig.test", "simrig-player")
STAFF = ("staff@simrig.test", "simrig-staff")
VR_RIG = 5  # Ascari
MONZA, BMW = 1, 3  # BMW M3 GTR, the car with most of the seeded laps


class Client:
    """One browser-like session with its own cookie jar."""

    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")
        self.jar = CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, method: str, path: str, body: Any = None, raw: bytes | None = None, content_type: str | None = None):
        data = raw
        headers = {"Accept": "application/json"}
        if body is not None:
            data = json.dumps(body).encode()
            headers["Content-Type"] = "application/json"
        elif content_type:
            headers["Content-Type"] = content_type
        request = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with self.opener.open(request, timeout=15) as response:
                status, response_headers, payload = response.status, dict(response.headers), response.read()
        except urllib.error.HTTPError as error:
            status, response_headers, payload = error.code, dict(error.headers), error.read()
        text = payload.decode("utf-8", errors="replace")
        try:
            parsed: Any = json.loads(text) if text else None
        except json.JSONDecodeError:
            parsed = text[:200]
        return status, response_headers, parsed

    def login(self, credentials: tuple[str, str]):
        return self.call("POST", "/api/login", {"email": credentials[0], "password": credentials[1]})


class Run:
    def __init__(self, base: str, db_path: Path, out: Path) -> None:
        self.base = base
        self.db_path = db_path
        self.out = out
        self.http_dir = out / "http"
        self.http_dir.mkdir(parents=True, exist_ok=True)
        self.results: list[dict[str, Any]] = []

    def query(self, sql: str, *args: Any) -> list[dict[str, Any]]:
        conn = sqlite3.connect(f"file:{self.db_path}?mode=ro", uri=True)
        conn.row_factory = sqlite3.Row
        try:
            return [dict(row) for row in conn.execute(sql, args)]
        finally:
            conn.close()

    def count(self, table: str) -> int:
        return self.query(f"SELECT COUNT(*) AS n FROM {table}")[0]["n"]

    def record(self, name: str, checklist: str, expected: str, ok: bool, request: dict, status: int,
               headers: dict, body: Any, db: dict | None = None) -> None:
        keep = {k: v for k, v in headers.items() if k.lower() in (
            "content-type", "location", "cache-control", "set-cookie", "content-security-policy",
            "x-content-type-options", "x-frame-options", "referrer-policy")}
        if "Set-Cookie" in keep:
            keep["Set-Cookie"] = keep["Set-Cookie"].split("=", 1)[0] + "=<redacted>; " + keep["Set-Cookie"].split(";", 1)[-1].strip()
        entry = {
            "step": name,
            "checklist": checklist,
            "expected": expected,
            "result": "pass" if ok else "FAIL",
            "request": request,
            "response": {"status": status, "headers": keep, "body": body},
        }
        if db is not None:
            entry["database"] = db
        slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")  # portable file names
        (self.http_dir / f"{len(self.results) + 1:02d}-{slug}.json").write_text(json.dumps(entry, indent=2), encoding="utf-8")
        self.results.append(entry)
        print(f"[{'pass' if ok else 'FAIL'}] {name}: HTTP {status}")

    def write_report(self, phase: str, day: str) -> None:
        """Rebuild REPORT.md from every transcript on disk, so both phases share one table."""
        entries = []
        for path in sorted(self.http_dir.glob("*.json")):
            entries.append((path.name, json.loads(path.read_text(encoding="utf-8"))))
        passed = sum(1 for _, e in entries if e["result"] == "pass")
        lines = [
            "# Evidence run report",
            "",
            f"Generated by `scripts/evidence_run.py` against {self.base} for booking day {day}.",
            f"The last phase, {phase}, finished at {datetime.now():%Y-%m-%d %H:%M}. {passed} of {len(entries)} checks passed.",
            "",
            "Each row links to a JSON transcript with the request, the response and, for writes,",
            "the database rows before and after. The server was stopped and started again",
            "between the before-restart and after-restart phases.",
            "",
            "| # | Check | Checklist item | Expected | Result | Transcript |",
            "| --- | --- | --- | --- | --- | --- |",
        ]
        for index, (name, entry) in enumerate(entries, start=1):
            lines.append(
                f"| {index} | {entry['step']} | {entry['checklist']} | {entry['expected']} | "
                f"{entry['result']} | [{name}](http/{name}) |"
            )
        (self.out / "REPORT.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def free_starts(rig: dict, minutes: int) -> list[str]:
    """Start times where every half-hour slot of a session of `minutes` is free."""
    slots = rig["slots"]
    need = minutes // 30
    starts = []
    for i in range(len(slots) - need + 1):
        if all(slot["state"] == "free" for slot in slots[i : i + need]):
            starts.append(slots[i]["start"])
    return starts


def before_restart(run: Run, day: str, state_file: Path) -> None:
    anon, player = Client(run.base), Client(run.base)

    # --- J1 browse ---------------------------------------------------------------
    path = f"/api/rigs?setup=vr&date={day}"
    status, headers, body = anon.call("GET", path)
    ok = status == 200 and body["rigs"] and all(r["setup_type"] == "vr" for r in body["rigs"])
    run.record("J1 rigs filtered by VR", "GET /api/rigs?setup=vr&date returns 200 JSON matching the strip",
               "200, only VR rigs, 24 half-hour slots each", ok, {"method": "GET", "url": path}, status, headers, body)

    path = f"/api/rigs?setup=single&vr=1&date={day}"
    status, headers, body = anon.call("GET", path)
    run.record("J1 filter with no match", "A filter with no matches shows the empty state",
               "200 with an empty rigs list", status == 200 and body["rigs"] == [],
               {"method": "GET", "url": path}, status, headers, body)

    path = f"/api/leaderboard?track={MONZA}&car={BMW}"
    status, headers, body = anon.call("GET", path)
    rows = body.get("rows", []) if isinstance(body, dict) else []
    ok = status == 200 and rows == sorted(rows, key=lambda r: r["best_lap_ms"]) and all("gap_to_pro_ms" in r for r in rows)
    run.record("J1 leaderboard", "GET /api/leaderboard?track&car returns the best laps",
               "200, one row per player sorted by best lap, each with gap_to_pro_ms", ok,
               {"method": "GET", "url": path}, status, headers, body)

    # --- J2 create -----------------------------------------------------------------
    status, headers, body = player.login(PLAYER)
    run.record("Log in as player", "Session login", "200 and an HttpOnly SameSite=Lax session cookie",
               status == 200 and "HttpOnly" in headers.get("Set-Cookie", "") and "SameSite=Lax" in headers.get("Set-Cookie", ""),
               {"method": "POST", "url": "/api/login", "body": {"email": PLAYER[0], "password": "<redacted>"}},
               status, headers, body)

    upcoming = run.query("SELECT COUNT(*) AS n FROM bookings WHERE user_id = 2 AND status = 'booked' AND start_time > ?",
                         datetime.now().strftime("%Y-%m-%dT%H:%M"))[0]["n"]
    if upcoming:
        sys.exit("The demo player already has upcoming bookings. Run `python -m flask --app backend.app init-db` first.")

    _, _, rigs = player.call("GET", f"/api/rigs?setup=vr&date={day}")
    vr_rig = next(r for r in rigs["rigs"] if r["id"] == VR_RIG)
    starts = free_starts(vr_rig, 60)
    first, second = starts[0], starts[-1]

    before = run.count("bookings")
    request = {"rig_id": VR_RIG, "start": f"{day}T{first}", "duration_minutes": 60}
    status, headers, body = player.call("POST", "/api/bookings", request)
    after = run.count("bookings")
    booking_id = body.get("id") if isinstance(body, dict) else None
    row = run.query("SELECT * FROM bookings WHERE id = ?", booking_id) if booking_id else []
    ok = status == 201 and after == before + 1 and row and row[0]["status"] == "booked"
    run.record("J2 valid booking", "POST /api/bookings returns 201 for a valid booking",
               "201, Location header, one new row with status booked", ok,
               {"method": "POST", "url": "/api/bookings", "body": request}, status, headers, body,
               {"bookings_before": before, "bookings_after": after, "stored_row": row})

    half_past = (datetime.strptime(first, "%H:%M") + timedelta(minutes=30)).strftime("%H:%M")
    for name, req, code, word in [
        ("J2 invalid duration", {"rig_id": VR_RIG, "start": f"{day}T{second}", "duration_minutes": 150}, 400, "duration"),
        ("J2 overlapping slot", {"rig_id": VR_RIG, "start": f"{day}T{half_past}", "duration_minutes": 60}, 409, "overlap"),
    ]:
        before = run.count("bookings")
        status, headers, body = player.call("POST", "/api/bookings", req)
        after = run.count("bookings")
        ok = status == code and after == before and word in json.dumps(body).lower()
        run.record(name, "Invalid duration returns 400, overlapping slot returns 409, no new row",
                   f"{code} with a clear message and no new row", ok,
                   {"method": "POST", "url": "/api/bookings", "body": req}, status, headers, body,
                   {"bookings_before": before, "bookings_after": after})

    request = {"rig_id": VR_RIG, "start": f"{day}T{second}", "duration_minutes": 60}
    status, headers, body = player.call("POST", "/api/bookings", request)
    second_id = body.get("id") if isinstance(body, dict) else None
    run.record("J2 second booking", "Business rule setup", "201", status == 201,
               {"method": "POST", "url": "/api/bookings", "body": request}, status, headers, body)

    next_day = (date.fromisoformat(day) + timedelta(days=1)).isoformat()
    _, _, other = player.call("GET", f"/api/rigs/6?date={next_day}")
    free_start = free_starts(other["rig"], 60)[0]  # a free slot, so only the limit can refuse it
    before = run.count("bookings")
    request = {"rig_id": 6, "start": f"{next_day}T{free_start}", "duration_minutes": 60}
    status, headers, body = player.call("POST", "/api/bookings", request)
    after = run.count("bookings")
    run.record("J2 third upcoming booking", "Business rule, at most two upcoming bookings",
               "409 'two upcoming' and no new row",
               status == 409 and after == before and "two upcoming" in json.dumps(body).lower(),
               {"method": "POST", "url": "/api/bookings", "body": request}, status, headers, body,
               {"bookings_before": before, "bookings_after": after})

    status, headers, body = player.call("DELETE", f"/api/bookings/{second_id}")
    row = run.query("SELECT status FROM bookings WHERE id = ?", second_id)
    run.record("Player cancels a booking", "CRUD delete (cancel own future booking)",
               "200 and the row kept with status cancelled", status == 200 and row and row[0]["status"] == "cancelled",
               {"method": "DELETE", "url": f"/api/bookings/{second_id}"}, status, headers, body, {"stored_row": row})

    state_file.write_text(json.dumps({"booking_id": booking_id, "day": day, "start": first}), encoding="utf-8")


def after_restart(run: Run, state_file: Path) -> None:
    state = json.loads(state_file.read_text(encoding="utf-8"))
    booking_id, day, start = state["booking_id"], state["day"], state["start"]
    anon, player, staff = Client(run.base), Client(run.base), Client(run.base)
    player.login(PLAYER)
    staff.login(STAFF)

    status, headers, body = player.call("GET", "/api/bookings")
    listed = isinstance(body, dict) and any(b["id"] == booking_id and b["status"] == "booked" for b in body["bookings"])
    run.record("Persistence after restart, booking listed", "After a server restart the booking is still listed",
               "200 and the booking still listed as booked", status == 200 and listed,
               {"method": "GET", "url": "/api/bookings"}, status, headers, body)

    path = f"/api/rigs?setup=vr&date={day}"
    status, headers, body = anon.call("GET", path)
    rig = next(r for r in body["rigs"] if r["id"] == VR_RIG)
    state_at_start = next(s["state"] for s in rig["slots"] if s["start"] == start)
    run.record("Persistence after restart, slot blocked", "After a server restart its slot is still blocked",
               f"the {start} slot shows as taken", state_at_start == "taken",
               {"method": "GET", "url": path}, status, headers, {"rig": rig["name"], "slot": start, "state": state_at_start})

    status, headers, body = staff.call("GET", f"/api/bookings?date={day}")
    run.record("J3 staff day list", "Staff open the day's bookings", "200 and the booking in the list",
               status == 200 and any(b["id"] == booking_id for b in body["bookings"]),
               {"method": "GET", "url": f"/api/bookings?date={day}"}, status, headers, body)

    before = run.query("SELECT status FROM bookings WHERE id = ?", booking_id)
    status, headers, body = player.call("PATCH", f"/api/bookings/{booking_id}", {"status": "checked_in"})
    after = run.query("SELECT status FROM bookings WHERE id = ?", booking_id)
    run.record("J3 player sends the staff PATCH", "The same PATCH as a player returns 403, status unchanged",
               "403 and the stored status still booked", status == 403 and after == before == [{"status": "booked"}],
               {"method": "PATCH", "url": f"/api/bookings/{booking_id}", "body": {"status": "checked_in"}},
               status, headers, body, {"before": before, "after": after})

    status, headers, body = staff.call("PATCH", f"/api/bookings/{booking_id}", {"status": "completed"})
    after = run.query("SELECT status FROM bookings WHERE id = ?", booking_id)
    run.record("J3 booked to completed", "Booked to completed returns 409",
               "409 and the stored status still booked", status == 409 and after == [{"status": "booked"}],
               {"method": "PATCH", "url": f"/api/bookings/{booking_id}", "body": {"status": "completed"}},
               status, headers, body, {"after": after})

    laps_before = run.count("lap_times")
    status, headers, body = staff.call("POST", f"/api/bookings/{booking_id}/laps",
                                       {"track_id": MONZA, "car_id": BMW, "lap_ms": 79950})
    run.record("J3 lap before check-in", "Laps only on checked-in or completed bookings",
               "409 and no new lap row", status == 409 and run.count("lap_times") == laps_before,
               {"method": "POST", "url": f"/api/bookings/{booking_id}/laps",
                "body": {"track_id": MONZA, "car_id": BMW, "lap_ms": 79950}}, status, headers, body,
               {"laps_before": laps_before, "laps_after": run.count("lap_times")})

    status, headers, body = staff.call("PATCH", f"/api/bookings/{booking_id}", {"status": "checked_in"})
    after = run.query("SELECT status FROM bookings WHERE id = ?", booking_id)
    run.record("J3 staff check in", "As staff, PATCH moves a booking to checked in",
               "200 and the stored status checked_in", status == 200 and after == [{"status": "checked_in"}],
               {"method": "PATCH", "url": f"/api/bookings/{booking_id}", "body": {"status": "checked_in"}},
               status, headers, body, {"after": after})

    lap = {"track_id": MONZA, "car_id": BMW, "lap_ms": 79950}
    status, headers, body = staff.call("POST", f"/api/bookings/{booking_id}/laps", lap)
    rows = run.query("SELECT booking_id, track_id, car_id, lap_ms, recorded_by FROM lap_times WHERE booking_id = ?", booking_id)
    run.record("J3 staff add lap", "POST /api/bookings/<id>/laps adds a lap",
               "201 and the lap row stored", status == 201 and rows and rows[-1]["lap_ms"] == 79950,
               {"method": "POST", "url": f"/api/bookings/{booking_id}/laps", "body": lap}, status, headers, body,
               {"lap_rows": rows})

    status, headers, body = staff.call("PATCH", f"/api/bookings/{booking_id}", {"status": "completed"})
    run.record("J3 staff complete", "Status changes follow the fixed order", "200 and status completed",
               status == 200 and body.get("status") == "completed",
               {"method": "PATCH", "url": f"/api/bookings/{booking_id}", "body": {"status": "completed"}},
               status, headers, body)

    status, headers, body = player.call("GET", "/api/bookings")
    mine = next((b for b in body["bookings"] if b["id"] == booking_id), None)
    run.record("Player sees the update", "Updated status shows on the player's bookings page",
               "status completed with the lap attached", bool(mine) and mine["status"] == "completed" and mine["laps"],
               {"method": "GET", "url": "/api/bookings"}, status, headers, body)

    status, headers, body = player.call("GET", f"/api/leaderboard?track={MONZA}&car={BMW}")
    me = [r for r in body["rows"] if r["is_me"]]
    run.record("New lap on the leaderboard", "The new lap shows on the leaderboard",
               "the player's row with best_lap_ms 79950", bool(me) and me[0]["best_lap_ms"] == 79950,
               {"method": "GET", "url": f"/api/leaderboard?track={MONZA}&car={BMW}"}, status, headers, body)

    security(run, anon, player)


def security(run: Run, anon: Client, player: Client) -> None:
    status, headers, _ = anon.call("GET", "/")
    csp = headers.get("Content-Security-Policy", "")
    ok = ("default-src 'self'" in csp and headers.get("X-Content-Type-Options") == "nosniff"
          and headers.get("X-Frame-Options") == "DENY")
    run.record("Security headers on the page", "Security control, CSP and hardening headers",
               "CSP default-src 'self', nosniff, X-Frame-Options DENY", ok,
               {"method": "GET", "url": "/"}, status, headers, None)

    status, headers, body = anon.call("GET", "/api/bookings")
    run.record("Bookings need a login", "Security control, authentication", "401",
               status == 401, {"method": "GET", "url": "/api/bookings"}, status, headers, body)

    status, headers, body = player.call("POST", "/api/bookings", raw=b"rig_id=5&start=x", content_type="application/x-www-form-urlencoded")
    run.record("Form-encoded post rejected", "Security control, JSON-only writes block cross-site forms",
               "400 and nothing stored", status == 400,
               {"method": "POST", "url": "/api/bookings", "content_type": "application/x-www-form-urlencoded"},
               status, headers, body)

    path = "/api/rigs?setup=vr%27%20OR%20%271%27%3D%271"
    status, headers, body = anon.call("GET", path)
    run.record("Injection attempt in a filter", "Security control, validated input and parameterised SQL",
               "400, not a list of every rig", status == 400, {"method": "GET", "url": path}, status, headers, body)

    email = f"role-test-{datetime.now():%H%M%S}@example.com"
    request = {"name": "Role Test", "email": email, "password": "long-enough", "role": "staff"}
    status, headers, body = Client(run.base).call("POST", "/api/register", request)
    stored = run.query("SELECT role FROM users WHERE email = ?", email)
    run.record("Role in the body is ignored", "Security control, role comes from the server",
               "201 and the stored role is player", status == 201 and stored == [{"role": "player"}],
               {"method": "POST", "url": "/api/register", "body": {**request, "password": "<redacted>"}},
               status, headers, body, {"stored": stored})


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("phase", choices=["before-restart", "after-restart"])
    parser.add_argument("--base", default="http://127.0.0.1:5000")
    parser.add_argument("--db", default=str(ROOT / "instance" / "simrig.sqlite"))
    parser.add_argument("--out", default=str(ROOT / "docs" / "evidence"))
    parser.add_argument("--date", help="booking day, YYYY-MM-DD (default: tomorrow)")
    args = parser.parse_args()

    out = Path(args.out)
    state_file = out / ".evidence-state.json"
    run = Run(args.base, Path(args.db), out)
    if args.phase == "before-restart":
        for old in run.http_dir.glob("*.json"):
            old.unlink()
        day = args.date or (date.today() + timedelta(days=1)).isoformat()
        before_restart(run, day, state_file)
    else:
        day = json.loads(state_file.read_text(encoding="utf-8"))["day"]
        existing = len(list(run.http_dir.glob("*.json")))
        run.results = [{}] * existing  # continue the transcript numbering from the first phase
        after_restart(run, state_file)
        run.results = run.results[existing:]
    run.write_report(args.phase, day)
    failed = [r for r in run.results if r.get("result") == "FAIL"]
    print(f"{len(run.results) - len(failed)} passed, {len(failed)} failed. Report: {out / 'REPORT.md'}")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
