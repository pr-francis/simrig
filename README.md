# SimRig

Racing-simulator lab booking with a lap leaderboard. Players find a free rig and book a
session; lab staff check players in, record their lap times and complete the session; the
leaderboard shows each player's best lap and the gap to a real Formula 1 pole lap.

Course project for CSE362c / CSE5531 Web Design Concepts, Fall 2026, team TEAM-PRS
(Pierre Ramez Francis and Mohamed Ali Saafan). The spec is [docs/proposal.pdf](docs/proposal.pdf).

![The home page: the welcome screen with the race along the bottom](docs/evidence/ui/home-1440.png)

## Run it

You need **Python 3.10+** and **Node.js 22.22+** (with npm). Then, from the repository root:

```bash
python3 run.py        # Windows: py run.py
```

That is the whole setup. The first run creates the Python environment, installs both sides'
packages, builds the front end and creates the database from the seed data (a few minutes);
later runs start in seconds and redo only what changed. Flask then serves the site and the
API on http://127.0.0.1:5000 (or the next free port) and your browser opens on it. Ctrl+C
stops it. Everything the app loads is in this repository, so once set up it runs with Wi-Fi off.

| Option | What it does |
| --- | --- |
| `--lan` | Also listen on your network and print the address to open on a phone on the same Wi-Fi |
| `--dev` | Vite's dev server with live reload, with Flask behind it for the API |
| `--reset` | Start the database again from the seed data |
| `--port 5050` | Try this port first (macOS uses 5000 for AirPlay; the script moves on by itself) |
| `--no-open` | Do not open a browser |

### Connecting a phone

Run `python3 run.py --lan` on a trusted network. Use the printed phone URL in Safari,
including `http://` and the selected port. Open the printed `/api/me` link first.
If it shows `{"user":null}`, the phone reached SimRig and you are signed out.
If only the home page fails, try adding `?quality=off` to the home URL.

If the test times out, check that both devices are on the same network and that
guest Wi-Fi or client isolation isn't blocking connections. On Linux with firewalld,
the launcher can print a command to allow the selected TCP port from the local subnet
for 15 minutes. Run it in a second terminal only if you trust that network.
The launcher never changes firewall settings itself.

### Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Player | `player@simrig.test` | `simrig-player` |
| Staff | `staff@simrig.test` | `simrig-staff` |

They exist only in the seed data for marking and are listed on the login page. New players
can register; registration always creates a player account.

## A tour

The home page is a scroll story. Four cars race along the bottom of the screen, and each
section brings its car to the lead: scroll on, or press a car to put it in front (the car
in the lead drops to second and the rest close up behind it). The caption on the right names
the leader and repaints it. The pictures behind each section crossfade as you scroll.

| | |
| --- | --- |
| ![Who are we: the lab in numbers, with the Porsche leading](docs/evidence/ui/home-race-1440.png) | ![Leaderboards on the home page, with the BMW leading](docs/evidence/ui/home-board-1440.png) |
| ![Rigs filtered to VR, with each rig's free half-hour slots](docs/evidence/ui/j1-rigs-vr-1440.png) | ![A booking made: the slot turns purple and the notice confirms it](docs/evidence/ui/j2-201-booked.png) |
| ![The staff page after a lap was recorded and the session completed](docs/evidence/ui/staff-after-lap.png) | ![The leaderboard with the new lap and its gap to the pole time](docs/evidence/ui/leaderboard-after-lap.png) |

On a phone every page works with a thumb: the top bar's links become a segmented control,
slot grids fit the width, the race runs along the bottom and the layout keeps clear of the
notch and the home indicator.

| | | | |
| --- | --- | --- | --- |
| ![Home on a phone](docs/evidence/ui/home-390.png) | ![Today's rigs on the home page, on a phone](docs/evidence/ui/home-race-390.png) | ![Booking on a phone](docs/evidence/ui/j2-201-booked-390.png) | ![Staff page on a phone](docs/evidence/ui/staff-after-lap-390.png) |

Without WebGL 2 the home page keeps its pictures, simplifies the header and hides the race
([1440 px](docs/evidence/ui/home-no-webgl-1440.png), [390 px](docs/evidence/ui/home-no-webgl-390.png)).
Every page respects reduced motion.

## The three journeys

### J1 Browse

On `/rigs` a player filters by setup (single screen, triple screen or VR), VR headset support
and day. The page calls `GET /api/rigs?setup=vr&date=YYYY-MM-DD`, and the server works out
which half-hour slots are free from that day's active bookings. Each rig shows a slot strip;
a filter with no match shows an empty state ([screenshot](docs/evidence/ui/j1-empty-state-1440.png)).
The leaderboard at `/leaderboard` calls `GET /api/leaderboard?track=…&car=…`.

### J2 Create

A logged-in player picks a rig, start time and duration on `/book/:rigId` and submits.
`POST /api/bookings` checks the login, the rig, a future start on the half-hour grid, 30 to
120 minutes in whole slots, opening hours, overlaps with booked or checked-in sessions on the
same rig (409) and the two-upcoming-bookings limit (409), then stores the booking as `booked`
and returns 201. The result appears in an `aria-live` region and the slot turns purple with a
"Yours" label. Players cancel their own future bookings on `/bookings`.
Screenshots: [201](docs/evidence/ui/j2-201-booked.png), [400](docs/evidence/ui/j2-400-duration.png),
[409 overlap](docs/evidence/ui/j2-409-overlap.png), [409 two upcoming](docs/evidence/ui/j2-409-two-upcoming.png),
[cancelling](docs/evidence/ui/bookings-before-cancel.png).

### J3 Update

On `/staff` a staff member opens a day's bookings, checks players in, records laps
(`POST /api/bookings/<id>/laps`) and completes sessions (`PATCH /api/bookings/<id>`). Status
changes follow a fixed order, from booked to checked in or no-show and from checked in to
completed. Anything else is a 409, and a player sending the same PATCH gets a 403 with the
stored status unchanged ([the page refusing a player](docs/evidence/ui/staff-as-player-1440.png)).
New laps update the leaderboard.

The full API with request and response shapes is in [docs/API.md](docs/API.md).

## Details worth a look

**The race.** The cars are real models (see Credits) fitted to the road by
`frontend/src/scenes/cars/gltf.ts`. Their wheels roll at road speed and tail-light streaks
lengthen during overtakes. A shared reflection probe lights the paint and glass. The lamps
move with the road, and tyre contact shadows follow each model's axle positions.
The race renders only while it is on screen. The
model files have the triangles the race camera can never see cut out
(`scripts/cull_hidden`, checked pixel for pixel), which takes 59% of the triangles off every frame.

**Graphics selection** runs once before React requests the 3D code. The WebGL 2 probe
uses the renderer family when available, CPU thread count, reported memory, pointer type and the
estimated pixel count of the race strip at the capped pixel ratio. For strips up to 400,000 pixels,
iPhones and selected mobile GPUs get three points toward Full. The page never runs
a benchmark or waits for slow frames to change quality.

- **Full** lights live 3D models with moving point lights when Auto scores at least four points.
- **Lite** uses cached views of the cars on lower-scoring devices and caps the
  canvas pixel ratio at 1. The shader approximates passing lights on the cached paint.
  Each rim uses its model's measured position, size, alloy colour and spoke count.
  The spokes blur over the brake detail while the highlights stay in place.
  Overtaking, car clicks and paint changes work without glass refraction or photo parallax.
- **Off** skips the scene code, models and lighting on software renderers, devices with
  very limited resources, or when WebGL 2 is unavailable. Reduced motion also uses this
  layout. The pictures, booking links, section navigation and leaderboards remain.

On the home page, use the top-row keys **Shift+1** for Auto, **Shift+2** for Full,
**Shift+3** for Lite and **Shift+4** for None. A brief label shows the selection and
the effective mode. Auto clears the URL override and runs the hardware check again.
The track and cars fade in together after their first complete frame.

The startup rules live in `frontend/src/lib/quality.ts`. In both race modes,
`frontend/src/scenes/race/wheelMotion.ts` smooths the time between frames to set
wheel and road marking blur. At 60 FPS the shutter spans about 16.7 ms, versus 6.9 ms at 144 FPS.

Load `/?quality=full`, `/?quality=lite` or `/?quality=off` to compare. The old
`/?quality=still` address opens the no-race layout. Load `/?perf=1` to see the initial
choice, Auto score breakdown and, while the race is running, FPS and draw counts in the browser console.
These counters are diagnostic only. Reload without a quality override to return to automatic selection.

**The top bar.** A floating capsule of liquid glass, in the manner of iOS 26: the page shows
through it blurred and brighter, with a bright top edge, a rim that catches the light, a
glint that follows the mouse, and a smaller glass lens that slides to the current page's link.
Its rim bends the page behind it, through an SVG filter in Chrome and Edge and a live copy of
the page in Firefox (`frontend/src/components/Header.tsx`, `src/lib/glassMap.ts`). Safari gets
the blur without the bend, and reduced transparency gets a solid bar.

![The top bar bending the slot strips that scroll under it](docs/evidence/ui/topbar-bend-1440.png)

**404 and favicon.** Unknown addresses show "Off track" over a night chase picture
([1440 px](docs/evidence/ui/not-found-1440.png), [390 px](docs/evidence/ui/not-found-390.png)).
The tab icon is an "SR" monogram drawn as paths in `frontend/public/favicon.svg`.

## Test

```bash
.venv/bin/python -m pytest          # the API (Windows: .venv\Scripts\python -m pytest)
npm --prefix frontend test          # date handling, race order, adaptive graphics and car models
npm --prefix frontend run lint      # oxlint
npm --prefix frontend run build     # type-checks and builds
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) maps every file to what it does and lists where to
look first when something breaks.

## Without run.py

The same steps by hand, for when you want to see each one:

```bash
python3 -m venv .venv                          # Windows: py -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
.venv/bin/python -m flask --app backend.app run           # http://127.0.0.1:5000
.venv/bin/python -m flask --app backend.app init-db       # start the data again from the seed
```

For development run Flask with `--debug` in one terminal and `npm --prefix frontend run dev`
in another; Vite forwards `/api` to Flask (`SIMRIG_API=http://127.0.0.1:5001` if Flask runs on
another port). Always start Flask and pytest through the venv's Python: a bare `flask` or
`pytest` can pick up another copy on your PATH and fail with "No module named 'flask'".

## Evidence

[docs/evidence/REPORT.md](docs/evidence/REPORT.md) lists 26 checks from the demo checklist,
each with a JSON transcript of the request, the response and the database rows before and
after:

```bash
.venv/bin/python -m flask --app backend.app init-db
.venv/bin/python -m flask --app backend.app run     # leave running, with the production build
python3 scripts/evidence_run.py before-restart
# stop Flask with Ctrl+C and start it again, then:
python3 scripts/evidence_run.py after-restart
```

Screenshots of every journey step at 1440 and 390 px are in [docs/evidence/ui](docs/evidence/ui).
`node scripts/screenshots.mjs` takes them all again from the production build, on a throwaway
copy of the seed database. Test, accessibility, build and security records are next to them;
see [docs/evidence/README.md](docs/evidence/README.md).

## Project layout

```text
simrig/
  run.py                    one command: set up, build and run
  requirements.txt          Flask and pytest
  backend/
    app.py                  application factory, security headers, serves frontend/dist
    db.py                   SQLite connection, transactions, init-db, demo bookings
    api/                    auth.py, catalog.py (J1), bookings.py (J2, J3), leaderboard.py
    schema.sql  seed.sql
    tests/                  pytest suite, one file per journey
  frontend/
    src/pages/              one component per route
    src/components/         header, slot strip, notices, paint swatches; home/ has one file per home section
    src/scenes/             the persistent race canvas, built-in cars and model fitting
    src/lib/story.ts        home scroll position, race order and section fades
    src/store.ts            shared state (Zustand)
    src/api.ts              typed fetch wrapper for /api
    src/styles/             tokens.css, then one partial per part, in order in index.css
    public/models/          the cars' model files (see docs/CAR_MODELS.md)
    public/images/          section pictures and rig thumbnails
    public/env/ draco/ posters/ assets/moments/
  scripts/
    evidence_run.py         the evidence checks; probe_ids.py, a defect probe
    screenshots.mjs         retakes docs/evidence/ui
    cull_hidden/            cuts the triangles the race never sees out of the model files
  docs/                     proposal.pdf, API.md, ARCHITECTURE.md, CAR_MODELS.md, DECISIONS.md, ASSETS.md, learning-log.md, evidence/
```

## Car models

The seed points each car at a model file in `frontend/public/models/`, named as the browser
fetches it (`/models/<file>`). A car whose file is missing, or fails to load, races as its
built-in version, designed in code for SimRig. To change a car's model, copy the `.glb` into
`frontend/public/models/`, set its `model_path` in `backend/seed.sql` and run
`python3 run.py --reset`. [docs/CAR_MODELS.md](docs/CAR_MODELS.md) has the steps, the options
for turning, sizing and repainting a model, and how to read the `[SimRig race]` console line.

## Credits

The four cars are Sketchfab models (CC BY and CC BY-NC licences), the section pictures are
racing screenshots supplied for the project, the studio lighting is Poly Haven's Studio
Small 03 (CC0), and the typefaces are Saira and Martian Mono (SIL OFL). Full credits are on
the `/credits` page and in [docs/ASSETS.md](docs/ASSETS.md).
