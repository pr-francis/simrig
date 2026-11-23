# Defect: odd ids crashed the API or slipped through

Found during the review on 23 November 2026 and fixed in commit `a7123bb`. The commit before
the fix is `7704eb2`.

## What went wrong

An id larger than SQLite's 64-bit integer range made the server fail with a 500 instead of
answering 400 or 404. The handlers checked that an id was a positive integer but not that it
could exist in the database, so the value reached `sqlite3`, which raised
`OverflowError: Python int too large to convert to SQLite INTEGER`. The route converter for
ids in URLs accepted digits of any length, and so did the query-string helper.

The same input checks let digits from other scripts through, because Python's `\d` and
`str.isdigit()` match them and `int()` converts them. A booking start written with
Arabic-Indic digits (`٢٠٢٦-11-24T18:00`) was stored as an ordinary booking with a 201, and
`/api/leaderboard?track=١` answered with Monza's board. Neither matches the documented
`YYYY-MM-DD` and digit-only formats.

Separately, an unknown `/api` URL sent with POST, PUT, PATCH or DELETE got a 405. The route
that serves the React pages also matched `/api/...` for GET, so Werkzeug reported a method
mismatch instead of a missing route.

## Before and after

`scripts/probe_ids.py` sends the same six requests to any checkout, with a throwaway
database. Its output for both versions is saved next to this file as
`probe-ids-before.txt` and `probe-ids-after.txt`.

| Request | Before (`7704eb2`) | After |
| --- | --- | --- |
| `POST /api/bookings` with `rig_id` 2^63 | 500 | 400, "Choose a rig.", `field: rig_id` |
| `GET /api/bookings/99999999999999999999` | 500 | 404, "Not found." |
| `GET /api/leaderboard?track=99999999999999999999&car=1` | 500 | 400, "Choose a track.", `field: track` |
| `GET /api/leaderboard?track=١&car=1` | 200 with Monza's board | 400, "Choose a track.", `field: track` |
| `POST /api/bookings` with `start` `٢٠٢٦-11-24T18:00` | 201, booking stored | 400, "Start time must look like YYYY-MM-DDTHH:MM." |
| `POST /api/no-such-route` | 405, "Method not allowed." | 404, "Not found." |

To reproduce:

```bash
git worktree add /tmp/before 7704eb2
python scripts/probe_ids.py /tmp/before
python scripts/probe_ids.py .
git worktree remove /tmp/before
```

## The fix

- `is_id()` in `backend/api/common.py` accepts a JSON integer only when it is between 1 and
  2^63 − 1, and `query_id()` accepts 1 to 19 ASCII digits in the same range.
- Ids in URLs use a route converter that matches 1 to 18 ASCII digits, so a longer id finds
  no route and is a 404 before any handler runs.
- The date and time patterns are compiled with `re.ASCII`, so `\d` means 0 to 9 only.
- The page route no longer matches paths under `/api`, so an unknown API URL is a JSON 404
  for every method.

## Regression tests

The tests were written to fail first. They live in `backend/tests/test_input_edges.py` and
`backend/tests/test_spa.py` (`test_unknown_api_route_is_a_404_for_every_method`). Run against
`7704eb2`, 15 of them fail. The huge ids raise `OverflowError`, a superscript two
(`car=²`) raises `ValueError` because `"²".isdigit()` is true but `int("²")` fails, the
Arabic-Indic digits get a 200 and a 201, and the unknown routes get a 405. All of them pass
on the fixed code.
