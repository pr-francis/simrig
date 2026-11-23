# SimRig

Racing-simulator lab booking with a lap leaderboard. Players find a free rig and book a
session; lab staff check players in, record their lap times and complete the session; the
leaderboard shows each player's best lap and the gap to a real Formula 1 pole lap.

Course project for CSE362c / CSE5531 Web Design Concepts, Fall 2026, team TEAM-PRS
(Pierre Ramez Francis and Mohamed Ali Saafan). The spec is [docs/proposal.pdf](docs/proposal.pdf).

![Home page with the 3D garage](docs/evidence/ui/home-1440.png)

## Prerequisites

| Tool | Version | Notes |
| --- | --- | --- |
| Python | 3.10 or newer | Tested with 3.10, 3.13, 3.14 and the 3.15 beta |
| Node.js and npm | Node 22.22 or newer | Tested with Node 22.23 and npm 10.9. React Router 8 asks for 22.22+ |
| A browser with WebGL | Chrome, Edge or Firefox | Without WebGL the home page loses its cars and keeps its pictures |

Everything the app loads at runtime is in this repository or bundled by Vite, so once the
two install steps below have run, the demo works with Wi-Fi off.

## Set up (once)

Run these from the repository root.

```bash
python3 -m venv .venv                # Windows: py -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
npm --prefix frontend install
```

Every command below starts Flask and pytest with `python -m`, so they always run from the
venv. A bare `flask` or `pytest` can pick up an older copy elsewhere on your PATH (for example
in `~/.local/bin` from a `pip install --user`), which fails with "No module named 'flask'".

The database is created on the first run from `backend/schema.sql` and `backend/seed.sql`,
in `instance/simrig.sqlite`. This command starts it again from the seed data at any time.

```bash
python -m flask --app backend.app init-db
```

## Run the demo (production build, one server)

```bash
npm --prefix frontend run build
python -m flask --app backend.app run
```

Open http://127.0.0.1:5000. Flask serves the built front end from `frontend/dist` and the
JSON API under `/api` from the same origin.

## Run for development (two terminals)

```bash
python -m flask --app backend.app run --debug   # terminal 1: API on port 5000
npm --prefix frontend run dev                   # terminal 2: open the address Vite prints
```

Vite forwards `/api` to Flask, so the session cookie works exactly as in the demo. If port
5000 is taken (macOS uses it for AirPlay), run Flask with `--port 5001` and start Vite with
`SIMRIG_API=http://127.0.0.1:5001 npm --prefix frontend run dev`.

## Test

```bash
python -m pytest                    # the API, about 6 seconds
npm --prefix frontend test          # date handling and the car model adapter, in Node
npm --prefix frontend run lint      # oxlint
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) maps every file to what it does and lists where to
look first when something breaks.

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Player | `player@simrig.test` | `simrig-player` |
| Staff | `staff@simrig.test` | `simrig-staff` |

These exist only in the seed data for marking and are listed on the login page. New
players can also register; registration always creates a player account.

## The three journeys

### J1 Browse

On `/rigs` a player filters by setup (single screen, triple screen or VR),
VR headset support and day. The page calls `GET /api/rigs?setup=vr&date=YYYY-MM-DD`, and the
server works out which half-hour slots are free from that day's active bookings. Each rig
shows a slot strip; a filter with no match shows an empty state. The leaderboard at
`/leaderboard` calls `GET /api/leaderboard?track=…&car=…`.

### J2 Create

A logged-in player picks a rig, start time and duration on `/book/:rigId` and
submits. `POST /api/bookings` checks the login, the rig, a future start on the half-hour
grid, 30 to 120 minutes in whole slots, opening hours, overlaps with booked or checked-in
sessions on the same rig (409) and the two-upcoming-bookings limit (409), then stores the
booking as `booked` and returns 201. The result appears in an `aria-live` region and the
slot turns purple with a "Yours" label. Players cancel their own future bookings on
`/bookings`.

### J3 Update

On `/staff` a staff member opens a day's bookings, checks players in, records
laps (`POST /api/bookings/<id>/laps`) and completes sessions (`PATCH /api/bookings/<id>`).
Status changes follow a fixed order, from booked to checked in or no-show and from checked
in to completed. Anything else is a 409, and a player sending the same PATCH gets a 403 with the
stored status unchanged. New laps update the leaderboard.

The full API with request and response shapes is in [docs/API.md](docs/API.md).

## Top bar, 404 page and favicon

**Top bar.** The bar is a floating capsule of liquid glass, in the manner of iOS 26. It lets
the page show through, blurred a touch and a little brighter and more saturated, with a bright edge
along the top, a thin rim that catches the light at two corners, a soft shadow under it and
a glint that follows the mouse. The current page's link sits in a smaller glass lens that
slides to the next link when you navigate; the lens is hidden on pages that have no link
(home, 404). Once the page scrolls under it the glass darkens a little so the links stay
readable. Hovering the SimRig logo flares its five start lights in turn. A logged-in user
gets a round glass plate with their initials, their name and role; a visitor gets a solid
"Log in" button. On a phone the bar has two rows and the links become a segmented control.

The rim also bends the page behind it, as Apple's glass does along its curved edge, using a
displacement map drawn for the bar's size (`src/lib/glassMap.ts`). The map reaches the page
two ways:

- Chrome and Edge run the SVG filter inside `backdrop-filter`.
- Firefox ignores a filter there, so the bar paints a live copy of the page with
  `-moz-element()` (the `<main>` column, the 3D scene and the two backdrops, lined up again on
  every scroll) and bends that copy with an ordinary CSS filter.
- Safari has neither, so it gets the blur, tint and rim without the bend.

A visitor who asks for reduced transparency gets a plain solid bar in every browser. The bend
only shows where something with contrast passes under the bar, such as the slot strips or text
scrolling past; over a dark, empty backdrop there is nothing to bend. The glass colours are
the `--glass-*` tokens in `tokens.css`, the code is in `frontend/src/components/Header.tsx`
and `frontend/src/styles/layout/header.css`, and everything rests under reduced motion.

![Top bar over the home hero at 1440 px](docs/evidence/ui/topbar-home-1440.png)

![The bar bending the slot strip that scrolls under it, in Chromium](docs/evidence/ui/topbar-bend-1440.png)

![The same bend in Firefox, through the page copy](docs/evidence/ui/topbar-bend-firefox-1440.png)

![Top bar for a visitor on /rigs at 1440 px](docs/evidence/ui/topbar-1440.png)

![Top bar for a logged-in player on /bookings at 1440 px](docs/evidence/ui/topbar-player-1440.png)

![Top bar for a logged-in player at 390 px](docs/evidence/ui/topbar-player-390.png)

**404 page.** Any address the app does not know shows "Off track" over the night chase
picture, with a link back to the start. Its heading rises letter by letter as the page opens
(an earlier version left the letters hidden under the line below), and the drifting picture
no longer adds a sideways scroll.

![404 page at 1440 px](docs/evidence/ui/not-found-1440.png)

![404 page at 390 px](docs/evidence/ui/not-found-390.png)

**Favicon.** The tab icon is an "SR" monogram, white letters and a red start-light bar on the
dark tile. It is drawn as paths in `frontend/public/favicon.svg`, so it needs no font, and it
stays readable at 16 px.

![The SR favicon at 128, 48, 32 and 16 px](docs/evidence/ui/favicon-sr.png)

## Evidence

[docs/evidence/REPORT.md](docs/evidence/REPORT.md) lists 26 checks from the demo checklist,
each with a JSON transcript of the request, the response and the database rows before and
after. These commands produce your own on the demo laptop.

```bash
python -m flask --app backend.app init-db
python -m flask --app backend.app run        # leave running, with the production build
python scripts/evidence_run.py before-restart
# stop Flask with Ctrl+C and start it again before the next command
python scripts/evidence_run.py after-restart
```

Screenshots for every journey at 390 and 1440 px, and for the top bar, the 404 page and the favicon, are in [docs/evidence/ui](docs/evidence/ui),
and test, accessibility, build and security records are next to them. See
[docs/evidence/README.md](docs/evidence/README.md).

## Project layout

```text
simrig/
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
    src/scenes/             the persistent canvas; garage/ holds the home garage, cars/ the built-in cars and model fitting
    src/lib/story.ts        scroll position to car index and section fade (the home page's scroll story)
    src/store.ts            shared state (Zustand)
    src/api.ts              typed fetch wrapper for /api
    src/styles/             tokens.css, then one partial per part, in order in index.css
    public/models/          the cars' model files (see docs/CAR_MODELS.md)
    public/images/          rig, car and closing-screen pictures
    public/env/ posters/ draco/ assets/moments/
  scripts/                  evidence_run.py, probe_ids.py
  docs/                     proposal.pdf, API.md, ARCHITECTURE.md, CAR_MODELS.md, DECISIONS.md, ASSETS.md, learning-log.md, evidence/
```

## Car models

The home page is a scroll story: a welcome section, then one car per section (the Porsche Carrera GT, BMW M3 GTR and Lamborghini Countach, with the Pagani Zonda F parked between them for the camera to pass). The seed points each car at a model file in `frontend/public/models/`, named
as the browser fetches it (`/models/<file>`). A car whose file is missing, or fails to load,
shows its built-in version instead, designed in code for SimRig. To change a car's model,
copy the `.glb` into `frontend/public/models/`, set its `model_path` in `backend/seed.sql`
and run `init-db`. [docs/CAR_MODELS.md](docs/CAR_MODELS.md) has the steps, the options for turning,
sizing and repainting a model, and how to read the `[SimRig garage]` console line.

## Credits

The four cars are Sketchfab models (CC BY and CC BY-NC licences), the pictures are concept images by the team, the studio lighting is Poly Haven's
Studio Small 03 (CC0), and the typefaces are Saira and Martian Mono (SIL OFL). Full credits
are on the `/credits` page and in [docs/ASSETS.md](docs/ASSETS.md).
