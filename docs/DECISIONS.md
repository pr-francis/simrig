# Decisions

Every dependency and every choice a later step relies on, with the reason. Newest
decisions go at the end of their section.

## Dependencies

| Package | Where | Why |
| --- | --- | --- |
| Flask 3.1, pytest | `requirements.txt` | The proposal's stack: JSON API, signed sessions, test client |
| Vite 8, React 19, TypeScript 7 | `frontend` (from `npm create vite`) | The plan's front-end foundation |
| react-router 8 | `frontend` | Client-side routes; filters live in the URL so a filtered page can be shared |
| three, @react-three/fiber, @react-three/drei | `frontend` | The one persistent 3D canvas and its helpers (GLTF loading, environment light, reflector floor, contact shadows, orbit controls) |
| zustand | `frontend` | Shared state between pages and the canvas (`src/store.ts`) |
| @types/three | `frontend` (dev) | Types for three.js |
| @fontsource-variable/saira, @fontsource-variable/martian-mono | `frontend` | Self-hosted OFL fonts, bundled by Vite, so no font CDN at runtime |
| oxlint, @vitejs/plugin-react, @types/node | `frontend` (dev, from the template) | Linting and the React plugin that came with the scaffold |
| @gltf-transform/cli 4.5.1, gltfjsx 6.5.3 | run with `npx`, not installed | The plan's car pipeline (`scripts/prep_car.py`) |
| Pillow | only for `scripts/prep_car.py` | Draws the replacement number plate and cleans the tyre texture; not needed to run the app |

Nothing else is installed. The evidence script uses the Python standard library only.

## Backend

- **The session holds only the user id.** Flask signs the cookie with a key kept in
  `instance/secret_key` (or `SIMRIG_SECRET_KEY`), and the role is loaded from the database
  on every request. A role sent in a request body is ignored, and a demoted staff member
  loses staff rights on their next request.
- **Writes run inside `BEGIN IMMEDIATE`.** SQLite takes its write lock before the overlap
  and limit checks, so two requests can never both pass the check and insert clashing
  bookings (`backend/db.py`, `write_transaction`).
- **Status codes.** A bad value inside the body (unknown `rig_id`, track or car) is a 400,
  because the request is wrong; an unknown id in the URL is a 404. A valid request that
  clashes with stored state (overlap, two-booking limit, rig in maintenance, illegal status
  change, lap on a session that is not under way) is a 409.
- **Opening hours are a server rule.** The proposal lists the J2 checks; on top of them the
  server rejects sessions outside 10:00 to 22:00 with a 400. Without it, a booking made with
  curl at 03:00 would exist but never appear on any slot strip.
- **Sessions sit on the 30-minute slot grid.** The server also rejects a start that is not on
  the hour or half hour, and a duration that is not 30, 60, 90 or 120 minutes, with a 400. The
  form only offers those values; without the rule, a 45-minute booking sent with curl would
  leave half a slot that nobody could book.
- **Staff do not book.** `POST /api/bookings` is for players; staff get a 403. Staff run
  sessions on the staff page.
- **Cancelling is a soft delete.** `DELETE /api/bookings/<id>` sets the status to
  `cancelled` so history and laps survive. It is the player's own action; staff use no-show.
- **Upcoming means booked and not yet started.** A session that is under way no longer
  counts towards the two-booking limit.
- **Times are local lab time stored as text** (`YYYY-MM-DDTHH:MM`). Comparing these strings
  orders them correctly, and the lab is in one place. The app reads the clock through
  `app.config["CLOCK"]`, which the tests replace with a fixed time.
- **Lap times are whole milliseconds**, accepted between 10 seconds and 15 minutes. The staff
  form takes `1:23.456` and converts it.
- **The leaderboard is derived, not stored.** It is computed from `lap_times` on each request,
  so it can never be out of date. Ties go to whoever set the time first.
- **Seed data.** One staff and one player login, as the plan asks, plus seven demo drivers who
  own past sessions so the leaderboard is not empty. The drivers' password hash is `!`, which
  can never match. `flask --app backend.app init-db` also adds a few upcoming bookings for the
  drivers relative to today, so the slot strips show taken slots; the tests skip those.
- **Reference laps** are the 2025 Formula 1 pole laps at the three seeded circuits, typed in
  by hand (sources on `/credits` and in `docs/ASSETS.md`). `ghost_path` stays empty until the
  full plan's `build_ghosts.py`.
- **Content Security Policy.** Same-origin only, no `unsafe-inline` for scripts or styles.
  `'wasm-unsafe-eval'` is allowed because the bundled meshopt decoder compiles WebAssembly to
  unpack the car; without it the scene fails and the page falls back to the poster.
  `blob:` and `data:` are allowed for images and fetches because three.js unpacks the
  model's textures that way.

## Front end

- **One persistent canvas.** `SceneCanvas` mounts the first time a route with a scene opens
  and then stays mounted, hidden and paused (`frameloop="never"`) on other routes. Scenes are
  registered by route in `src/scenes/registry.ts`, so Garage, Telemetry Theatre, Drift Lab and
  Legends each become one new file plus one line. three.js and its helpers load in their own
  chunk, only when a scene is needed.
- **The canvas waits for the intro.** While the start lights run, the car and the HDR download
  in the background but the canvas is not created, so compiling shaders cannot stall the
  lights. The poster covers the hero until the first 3D frame and then fades out.
- **The frame loop only runs when something moves:** `always` while the hero is on screen and
  motion is allowed, `demand` otherwise (reduced motion, or scrolled past the hero).
- **Reduced motion** turns off the intro, the auto-rotate, damping and the pause button, and
  the canvas redraws only on input.
- **Accessibility of the turntable.** Auto-rotate starts on its own, so there is a pause
  button (WCAG 2.2.2). Drags turn the car only horizontally; vertical swipes still scroll the
  page on phones (`touch-action: pan-y`).
- **Timing colours always come with text.** Purple means yours or fastest, green free or a
  personal best, grey taken. Every slot cell has a text name, taken and closed cells are
  hatched, your cells carry a dot, and a legend spells it out. Contrast was checked against
  WCAG AA (text 4.5:1, slot cells and control outlines 3:1).
- **The booking form leaves validation to the server** (`noValidate`), so its 400 and 409
  messages appear in the page's live region exactly as the API sends them.
- **Plain CSS with tokens.** Every colour, typeface, size and space is a custom property in
  `tokens.css`; components use classes in `base.css`. The 3D scene reads the same tokens with
  `cssVar()`.

## The car and the scene

- **Model choice.** Sketchfab downloads need an account, so the car comes from the Khronos
  glTF Sample Assets: "Car Concept", CC-BY 4.0. Its licence excludes the Khronos and
  3D Commerce logos, so `scripts/prep_car.py` removes them (emissive logo texture, number
  plate, tyre sidewall colour and normal maps) before compressing. The plan's Kenney Car Kit
  fallback was not reachable from the build machine.
- **Compression.** The plan's `gltf-transform optimize --compress meshopt --texture-compress
  webp --texture-size 2048`, plus `--palette false --instance false` so the paint keeps its own
  material for the colour swatches and gltfjsx output stays simple. 11.8 MB became 1.8 MB.
- **Glass** is plain transparent glass instead of transmission glass, which saves a render
  pass each frame and looks the same at turntable distance.
- **Floor.** drei's `MeshReflectorMaterial` mixes the reflection into the floor's diffuse
  colour, and the scene's environment intensity overrides the floor's own, which lit the floor
  grey. The floor therefore gets its own dim, even environment map. Its reflection renders at
  512 px (256 on phones); it is blurred, so it looks the same and costs a quarter.
- **Paint swatches** read `cars.palette` from the API and set the body colour with R3F's
  `material-color` prop.
- **No adaptive quality yet.** The plan leaves quality tiers and drei's `PerformanceMonitor`
  for later; the device pixel ratio is capped at 2 (1.5 on phones) as planned.

## Left for after the deadline

Telemetry Theatre and ghost laps, Drift Lab, Legends cards, the 3D rig floor and Pit Wall,
the entry-ticket animation, sound, post-processing and GSAP, quality tiers and Lite mode.
The schema already has `tracks.centreline_path`, `reference_laps.ghost_path`,
`cars.model_path` and `cars.palette` for them.
