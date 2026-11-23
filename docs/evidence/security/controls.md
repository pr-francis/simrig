# Security controls

Each threat that applies to SimRig, the control in place, and the evidence that verifies it.
Test names refer to `backend/tests/`; transcript numbers refer to `../http/`.

| Threat | Control | Verified by |
| --- | --- | --- |
| A player progresses a booking or records laps (privilege escalation) | Staff-only routes call `require_staff()`; the role is loaded from the database on every request, never taken from the request | `test_player_sending_the_staff_patch_gets_403_and_nothing_changes`, `test_role_in_the_request_body_is_ignored`, `test_player_cannot_add_laps`, `test_role_is_read_from_the_database_not_the_cookie`; transcript 14 shows the stored status before and after |
| Someone registers as staff | Registration always stores `player`; a `role` in the body is ignored | `test_register_ignores_a_role_sent_by_the_client`; transcript 26 |
| A forged or edited session cookie | Flask signs the cookie with a secret key that is not in the repository (`instance/secret_key` or `SIMRIG_SECRET_KEY`); the cookie holds only the user id | Code: `backend/app.py`, `_load_secret_key`; `.gitignore` excludes `instance/` |
| Session theft through script or cross-site requests | Cookie is `HttpOnly` and `SameSite=Lax`; a new session is started on login (no fixation) | `test_session_cookie_is_http_only_and_same_site`; `headers.txt` |
| Cross-site request forgery | Writes accept only `application/json`, which a cross-site HTML form cannot send; `SameSite=Lax` keeps the cookie off cross-site POSTs | `test_body_that_is_not_json_returns_400`; transcript 24 |
| SQL injection | Every query uses `?` placeholders; filters are validated against fixed values first | `test_invalid_filters_return_400`; transcript 25 sends `vr' OR '1'='1` and gets a 400 |
| Cross-site scripting | React escapes all text; there is no `dangerouslySetInnerHTML`; the CSP allows scripts and styles only from our origin, with no `unsafe-inline` | `test_security_headers_are_set`; `headers.txt` |
| Clickjacking | `X-Frame-Options: DENY` and `frame-ancestors 'none'` | `test_security_headers_are_set`; `headers.txt` |
| Double booking by a race between two requests | The overlap check and the insert run inside one `BEGIN IMMEDIATE` transaction | Code: `backend/db.py`, `write_transaction`; overlap tests in `test_bookings.py` |
| Invalid data reaching the database | Server-side validation of every field before any write; CHECK constraints in `schema.sql` as a second line | 400 tests in `test_bookings.py`, `test_staff.py` and `test_auth.py`; transcripts 6 and 7 show the row count unchanged |
| Password disclosure | Passwords are stored as PBKDF2-SHA256 hashes with 600,000 iterations; unknown emails still run a hash check, so timing does not reveal which accounts exist | `test_register_creates_a_player_and_logs_them_in` checks the stored hash |
| Reading files outside the build folder | Static files are served through `safe_join`; missing files are a 404, not the index page | `test_path_traversal_does_not_escape_the_build_folder`, `test_missing_asset_is_a_real_404_not_the_index` |
| Open redirect after login | The `next` parameter is followed only when it is a path on this site | Code: `frontend/src/pages/LoginPage.tsx`, `safeNext` |
| Oversized request bodies | `MAX_CONTENT_LENGTH` is 64 KB; larger bodies get a JSON 413 | `test_oversized_body_returns_json_413` |
| Malformed ids crashing a handler | Ids in bodies, paths and query strings must be ASCII digits within SQLite's 64-bit range; anything else is a 400 or 404, never a 500 | `test_huge_rig_id_in_a_booking_is_a_400`, `test_huge_ids_in_the_url_are_404`, `test_dates_must_use_ascii_digits` in `test_input_edges.py` |
| Stale private data in caches | Every `/api` response has `Cache-Control: no-store` | `test_api_responses_are_not_cached`; `headers.txt` |

## Known limits

- No rate limiting on login. Fine for a lab on a local network, worth adding before any public
  hosting.
- Flask's development server serves the demo. The project rules do not require production
  hosting; a production setup would put a WSGI server such as Gunicorn in front, with HTTPS and
  `SESSION_COOKIE_SECURE`.
- The demo passwords are in `seed.sql` and the README on purpose, for marking. A real
  deployment would create accounts without them.
