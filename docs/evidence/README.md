# Evidence

The folders follow the four groups the project rules ask for (UI, HTTP and validation,
quality, and security).
The files here were produced in the build workspace, with Flask serving the production build.
The screenshots come from `node scripts/screenshots.mjs` (headless Chromium on the laptop's GPU,
a throwaway copy of the seed database). Re-run the same steps on the demo laptop with Wi-Fi off
and replace them with your own before submitting.

| Folder or file | What it shows | How to reproduce |
| --- | --- | --- |
| `REPORT.md` and `http/` | 26 checks from the demo checklist, covering J1 filters and the leaderboard, J2 201/400/409 with database row counts, persistence across a real server restart, J3 403 and 409 with stored status before and after, lap entry, and the security controls | `python scripts/evidence_run.py before-restart`, restart Flask, `python scripts/evidence_run.py after-restart` |
| `ui/` | Every journey step at 1440 px, with the booking form (201, 400, 409), the staff page after a lap and the player's bookings also at 390 px (`-390` files); the filtered rigs page, empty state and leaderboard at both widths; the home page's welcome screen, two of its sections with the race (`home-race-*`, `home-board-1440`), the no-WebGL version, credits, and the staff page refusing a player; the liquid-glass top bar over the home page (and its bend in Chromium and in Firefox, `topbar-bend-*`), for a visitor and for a logged-in player at both widths (`topbar-*`), the 404 page at both widths (`not-found-*`) and the SR favicon (`favicon-sr.png`). The 400 is sent with its duration changed on the way to the server, as a client that skips the form's own choices would send it | `node scripts/screenshots.mjs` after `npm --prefix frontend run build`, or Chrome DevTools' device toolbar at 390 and 1440 px |
| `quality/pytest-output.txt` | All 176 tests passing, one line per test | `python -m pytest -v` |
| `quality/axe-summary.txt`, `quality/axe-results.json` | axe-core WCAG 2.1 A/AA and best-practice rules on every page at 390 and 1440 px, with no violations | axe DevTools extension, or Lighthouse's accessibility audit |
| `quality/build-output.txt` | The production build and its chunk sizes (three.js loads in its own chunk) | `npm --prefix frontend run build` |
| `quality/performance.md` | Frame-time measurements and what they mean | DevTools Performance panel |
| `quality/defect-oversized-ids.md`, `quality/probe-ids-before.txt`, `quality/probe-ids-after.txt` | A defect found in review (odd ids gave 500s or slipped through), its root cause, the fix, and the same six requests answered by the commit before the fix and by the fixed code | `python scripts/probe_ids.py <checkout>`, steps in the file |
| `quality/diagnosis-paused-turntable.md` | A diagnosis where the first evidence could not name the cause, the further evidence collected, and the conclusion | Steps in the file; confirm on the demo laptop with a Performance trace |
| `security/headers.txt` | Live response headers, showing a CSP without `unsafe-inline`, `nosniff`, `X-Frame-Options: DENY`, `no-store` on the API, and an HttpOnly, SameSite=Lax session cookie | `curl -sS -D - -o /dev/null http://127.0.0.1:5000/` |
| `security/controls.md` | Threats, the control for each, and the evidence that verifies it | Links to tests and transcripts |

Two checklist items need a person at the demo laptop, the DevTools network panel showing
`GET /api/rigs?setup=vr&date=…` next to the slot strip and the restart done by hand. The
script covers the same requests and the restart check, but the screenshots of DevTools itself
have to be yours.
