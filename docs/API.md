# SimRig API

All routes live under `/api` and speak JSON. Writes need `Content-Type: application/json`;
any other body is a 400, which also stops cross-site HTML forms. Errors always look like
`{"error": "message", "field": "name"}` (`field` only when one input is at fault).

Times are local lab time. Booking starts are `YYYY-MM-DDTHH:MM`, days are `YYYY-MM-DD`.
The lab is open 10:00 to 22:00 and slots are 30 minutes long.

| Status | Meaning here |
| --- | --- |
| 200 | Read or update worked |
| 201 | Created (booking, lap, account) |
| 204 | Logged out |
| 400 | The input is missing or invalid (bad date, duration, unknown rig, not JSON) |
| 401 | Not logged in |
| 403 | Logged in, but the role or owner is wrong |
| 404 | No such booking, rig or route |
| 409 | Valid input that clashes with stored state (overlap, limit, illegal status change) |

## Accounts

| Method and path | Who | Body | Success |
| --- | --- | --- | --- |
| `POST /api/register` | anyone | `{name, email, password}` | 201 `{user}`, logged in as a player. 409 if the email exists |
| `POST /api/login` | anyone | `{email, password}` | 200 `{user}`. 401 on a wrong email or password |
| `POST /api/logout` | anyone | none | 204 |
| `GET /api/me` | anyone | none | 200 `{user}` or `{user: null}` |

`user` is `{id, name, email, role}` with `role` either `player` or `staff`. The session
cookie (HttpOnly, SameSite=Lax, signed) carries only the user id; the role is read from the
database on every request, and a `role` sent in a body is ignored.

## J1 Browse

### `GET /api/rigs?setup=&vr=&date=`

`setup` is `single`, `triple` or `vr` (optional), `vr=1` keeps only rigs with a VR headset,
`date` defaults to today. Anything else in those parameters is a 400.

```json
{
  "date": "2026-11-24",
  "opening": "10:00",
  "closing": "22:00",
  "slot_minutes": 30,
  "filters": { "setup": "vr", "vr": false },
  "rigs": [
    {
      "id": 5,
      "name": "Ascari",
      "setup_type": "vr",
      "has_vr": true,
      "screens": 0,
      "spec": "12 Nm direct-drive wheel, load-cell pedals, VR headset",
      "status": "active",
      "free_slots": 22,
      "slots": [{ "start": "10:00", "end": "10:30", "state": "free" }]
    }
  ]
}
```

Slot `state` is `free`, `taken` (someone else's booked or checked-in session), `mine` (the
logged-in player's), `past` (already started) or `closed` (rig in maintenance). A filter
with no match returns 200 with `"rigs": []`.

### `GET /api/rigs/<id>?date=`

The same rig object with its slot strip, inside `{date, opening, closing, slot_minutes, rig}`.
404 for an unknown rig.

### `GET /api/tracks` and `GET /api/cars`

`{tracks: [{id, name, country, length_km}]}` and
`{cars: [{id, name, class, model_path, palette}]}`, where `palette` is a list of hex colours.

### `GET /api/leaderboard?track=<id>&car=<id>`

Both parameters are required (400 when missing or unknown).

```json
{
  "track": { "id": 1, "name": "Monza", "country": "Italy", "length_km": 5.793 },
  "car": { "id": 1, "name": "Formula Hybrid", "class": "Formula" },
  "reference": { "driver_code": "VER", "season": 2025, "lap_ms": 78792 },
  "rows": [
    {
      "position": 1,
      "user_id": 3,
      "name": "Omar Hassan",
      "best_lap_ms": 80418,
      "laps": 2,
      "set_at": "2026-10-06T18:41:00",
      "gap_to_leader_ms": 0,
      "interval_ms": null,
      "gap_to_pro_ms": 1626,
      "is_me": false
    }
  ]
}
```

Rows are derived from `lap_times` on every request, and nothing is cached. Each player gets
one row with their best lap, ordered by time and then by who set it first.

## J2 Create

### `POST /api/bookings` (player)

```json
{ "rig_id": 5, "start": "2026-11-24T18:00", "duration_minutes": 60 }
```

The server runs these checks in this order.

| Check | Response |
| --- | --- |
| Logged in | 401 |
| Player account (staff run sessions, they do not book) | 403 |
| Body is a JSON object with an integer `rig_id`, a `start` like `YYYY-MM-DDTHH:MM` and an integer `duration_minutes` | 400 |
| Start on the hour or half hour (the 30-minute slot grid) | 400, `field: start` |
| Duration between 30 and 120 minutes | 400, `field: duration_minutes` |
| Duration in whole 30-minute slots (30, 60, 90 or 120) | 400, `field: duration_minutes` |
| Rig exists | 400, `field: rig_id` |
| Rig is active, not in maintenance | 409 |
| Start time is in the future | 400 |
| Session starts and ends inside opening hours | 400 |
| No overlap with a booked or checked-in session on the same rig | 409 |
| The player has fewer than two upcoming (booked, not yet started) sessions | 409 |

The checks and the insert run inside one `BEGIN IMMEDIATE` transaction, so two requests
cannot both pass the overlap check. Success is a 201 with the booking and a `Location` header.

```json
{
  "id": 31,
  "status": "booked",
  "start": "2026-11-24T18:00",
  "end": "2026-11-24T19:00",
  "duration_minutes": 60,
  "created_at": "2026-11-23T09:00:00",
  "rig": { "id": 5, "name": "Ascari", "setup_type": "vr" },
  "user": { "id": 2, "name": "Demo Player" },
  "laps": []
}
```

### `GET /api/bookings?date=` (logged in)

Players get their own bookings (all of them, or one day with `date`). Staff get every
booking on `date` (default today). 401 when logged out.

### `GET /api/bookings/<id>`

The owner or staff. 403 for another player, 404 for an unknown id.

### `DELETE /api/bookings/<id>` (the player who made it)

Cancels a future booking that is still `booked`. The row is kept with status `cancelled`,
so history and laps survive and the slot is free again. 403 for someone else's booking,
409 if it already started or is not `booked`.

## J3 Update (staff)

### `PATCH /api/bookings/<id>`

```json
{ "status": "checked_in" }
```

`status` must be `checked_in`, `completed` or `no_show` (400 otherwise). These are the only
allowed changes.

| From | To |
| --- | --- |
| booked | checked_in, no_show |
| checked_in | completed |

Every other change is a 409 and nothing is stored. Booked to completed, for example, gets
"Cannot change a booking from booked to completed. It must be checked in first."
Logged out is 401, a player is 403 with the stored status unchanged, unknown id is 404.

### `POST /api/bookings/<id>/laps`

```json
{ "track_id": 1, "car_id": 1, "lap_ms": 79950 }
```

`lap_ms` is an integer between 10000 and 900000 (0:10.000 to 15:00.000). Unknown track or
car is a 400. The booking must be `checked_in` or `completed`, otherwise 409. Success is 201
with `{id, booking_id, lap_ms, track, car, recorded_at}`; `recorded_by` is the staff member.
