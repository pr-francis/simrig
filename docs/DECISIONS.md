# Decisions

Every dependency and every choice a later step relies on, with the reason. Newest
decisions go at the end of their section.

## Dependencies

| Package | Where | Why |
| --- | --- | --- |
| Flask 3.1, pytest | `requirements.txt` | The proposal's stack, with a JSON API, signed sessions and a test client |
| Vite 8, React 19, TypeScript 7 | `frontend` (from `npm create vite`) | The plan's front-end foundation |
| react-router 8 | `frontend` | Client-side routes; filters live in the URL so a filtered page can be shared |
| three, @react-three/fiber, @react-three/drei | `frontend` | The one persistent 3D canvas and its helpers (GLTF loading, environment light, reflector floor, contact shadows, orbit controls) |
| zustand | `frontend` | Shared state between pages and the canvas (`src/store.ts`) |
| @types/three | `frontend` (dev) | Types for three.js |
| @fontsource-variable/saira, @fontsource-variable/martian-mono | `frontend` | Self-hosted OFL fonts, bundled by Vite, so no font CDN at runtime |
| oxlint, @vitejs/plugin-react, @types/node | `frontend` (dev, from the template) | Linting and the React plugin that came with the scaffold |
| @gltf-transform/cli 4.5.1 | run with `npx` when a model file needs compressing, not installed | The command in `docs/CAR_MODELS.md`; not needed to run the app |
| meshoptimizer 1.3.0 | `scripts/cull_hidden` only | Re-encodes a model's index buffers after `scripts/cull_hidden` cuts the triangles the race camera never sees; offline, not needed to run the app |

Nothing else is installed. The evidence script uses the Python standard library only, and
the front end's tests (`npm test`) use Node's own test runner, so they add no package.

## Backend

- The session cookie holds only the user id. Flask signs it with a key kept in
  `instance/secret_key` (or `SIMRIG_SECRET_KEY`), and the role is loaded from the database
  on every request. A role sent in a request body is ignored, and a demoted staff member
  loses staff rights on their next request.
- Writes run inside `BEGIN IMMEDIATE`, so SQLite takes its write lock before the overlap
  and limit checks. Two requests can never both pass the check and insert clashing
  bookings (`backend/db.py`, `write_transaction`).
- A bad value inside the body (unknown `rig_id`, track or car) is a 400, because the
  request is wrong, while an unknown id in the URL is a 404. A valid request that clashes
  with stored state (overlap, two-booking limit, rig in maintenance, illegal status change,
  lap on a session that is not under way) is a 409.
- Opening hours are a server rule on top of the proposal's J2 checks. Sessions outside
  10:00 to 22:00 get a 400; without the rule, a booking made with curl at 03:00 would exist
  but never appear on any slot strip.
- Sessions sit on the 30-minute slot grid. The server rejects a start that is not on the
  hour or half hour, and a duration that is not 30, 60, 90 or 120 minutes, with a 400. The
  form only offers those values, and without the rule a 45-minute booking sent with curl
  would leave half a slot that nobody could book.
- Staff do not book. `POST /api/bookings` is for players and gives staff a 403; staff run
  sessions on the staff page.
- Cancelling is a soft delete. `DELETE /api/bookings/<id>` sets the status to `cancelled`
  so history and laps survive. It is the player's own action, and staff use no-show instead.
- An upcoming booking is one that is booked and not yet started. A session that is under
  way no longer counts towards the two-booking limit.
- Times are local lab time stored as text (`YYYY-MM-DDTHH:MM`). Comparing these strings
  orders them correctly, and the lab is in one place. The app reads the clock through
  `app.config["CLOCK"]`, which the tests replace with a fixed time.
- Lap times are whole milliseconds, accepted between 10 seconds and 15 minutes. The staff
  form takes `1:23.456` and converts it.
- The leaderboard is derived from `lap_times` on each request and never stored, so it
  cannot go out of date. Ties go to whoever set the time first.
- The seed data has the one staff and one player login the plan asks for, plus seven demo
  drivers who own past sessions so the leaderboard is not empty. The drivers' password hash
  is `!`, which can never match. `python -m flask --app backend.app init-db` also adds a few upcoming
  bookings for the drivers relative to today, so the slot strips show taken slots; the
  tests skip those.
- The reference laps are the 2025 Formula 1 pole laps at the three seeded circuits, typed
  in by hand (sources on `/credits` and in `docs/ASSETS.md`). `ghost_path` stays empty until
  the full plan's `build_ghosts.py`.
- The Content Security Policy allows the page's own origin only, with no `unsafe-inline`
  for scripts or styles. `'wasm-unsafe-eval'` is allowed because the bundled meshopt
  decoder compiles WebAssembly to unpack the car, and without it the scene fails and the
  page falls back to the poster. `blob:` and `data:` are allowed for images and fetches
  because three.js unpacks the model's textures that way.
- Ids in bodies, paths and query strings must be ASCII digits within SQLite's 64-bit range.
  Python's `\d` also matches other scripts' digits, and an id past 2^63 made SQLite raise an
  overflow error, so both are now a clean 400 or 404 instead of a 500.

## Front end

- There is one persistent canvas. `SceneCanvas` mounts the first time a route with a scene
  opens and then stays mounted, hidden and paused (`frameloop="never"`) on other routes.
  Scenes are registered by route in `src/scenes/registry.ts`, so Garage, Telemetry
  Theatre, Drift Lab and Legends each become one new file plus one line. three.js and its
  helpers load in their own chunk, only when a scene is needed.
- There is no intro. The start-lights intro was removed because the design rules
  allow no intro, gate or loader before the page; git history keeps it. The hero enters
  once on load instead (the headline rises line by line, `data-enter` with the `m-enter`
  class set in `main.tsx`), and the wordmark's five lights come on as it does. The poster
  covers the hero until the first 3D frame and then fades out.
- The frame loop runs continuously only while something moves: the turntable turning, the
  camera panning, a car rolling in or changing paint. Otherwise it is `demand`, so an idle
  home page draws no frames, and a drag, a paint change or a resize draws only what it needs.
- Under reduced motion the garage stays still: no turning on its own, no roll-in or flick,
  and the camera cuts between cars instead of panning. The hero, notices and slots fade in
  place instead of moving.
- The turntable rests until the visitor drags it round. It used to turn on its own, which
  kept the GPU busy on every visit and needed a pause button (WCAG 2.2.2); at rest it needs
  neither. Drags turn the car only horizontally, and vertical swipes still scroll the page
  on phones (`touch-action: pan-y`).
- The header lies over the page (`position: fixed`, opaque). The home hero is one whole
  screen from the top with the header over its first lines, and every other page starts
  below it. `scroll-padding-top` keeps a focused control or a linked section clear of it.
- The home page is a scroll story: a welcome section on its own (a night-chase picture, no
  car, so it is the same with or without WebGL), then one car per section, every car in
  turn (who we are, rigs free today, a car's leaderboards, how booking works). The canvas stays hidden until the welcome
  section scrolls away, and the camera stands one bay before the first car until then. The page scrolls natively; `lib/story.ts` turns the
  scroll position into a fractional car index that the canvas reads each frame, so the
  camera slides along the row of parked cars on its spring instead of jumping, and into
  `--away` and `--shift` properties that fade and nudge each section as it comes and goes.
  A car picker would have fought the scroll for control of the same state, so there is none;
  a dot per section (also a way to jump) and a caption with the car's paints sit beside the
  story instead. A fixed canvas under scrolling sections needed no library, so no
  dependency was added.
- On a wide screen the sections are transparent, one viewport tall, with their words in the
  left 62% and the car in the right 38%. On a phone each section starts with a spacer that
  shows the car and its words sit on an opaque panel that slides up over it, so the next
  car is revealed by the next spacer. Cars change while the next section's top edge crosses
  the screen (the middle on a wide screen, the lower part on a phone, where the car is
  hidden by then), and a parked car beside the camera is not drawn at all, so it never
  sits behind the words.
- Motion on the home page is a handful of named jobs, all on `transform`, `opacity` and the
  individual `translate`, `scale` properties (compositor only), and each rewinds when the
  page moves on. Entrances are transitions keyed on `data-active` (the section on screen,
  set by `lib/story.ts`) or the welcome section's `data-go`: slow in, quick out, so a
  fast scroll never waits for them. Words rise through a mask (`SplitText`), blocks arrive
  in turn (`data-reveal` with `--d` in milliseconds), slots, lap rows and each step's rule
  come in as waves, and four figures count up (`CountUp` writes to the element, not to
  state). The welcome section opens with five start lights that go out together, as on a
  grid, then the headline rises and a band of light crosses the picture; any key, click or
  wheel skips straight to the end of the lights. The picture slides against the cursor and
  a warm light follows it, the letters of SimRig lift towards it, and the two buttons lean
  in (`useMagnet`). A ring of light closes round each car as the camera arrives, a line
  under the header shows how far the story has come, the opening hours on the closing
  screen roll into place like an odometer, and a ring follows the cursor on the home page
  (it says "Spin" over a car). Under reduced motion all of this is already at its end
  state: no sequence, no glow, no ring, nothing waiting to appear. No library was added.
- The home page snaps from section to section (`scroll-snap-type`, set while the page is
  open): `mandatory` with `scroll-snap-stop: always` on a wide screen, where every section is
  exactly one viewport, so a flick moves one section and the page always rests centred on
  one; `proximity` below that and under reduced motion, because a phone's sections can be
  taller than the screen and must stay scrollable.
- The home page has a picture behind each section (`components/home/Backdrop.tsx`), fixed
  under the canvas and crossfading with the story. The garage floor fades out to its edges
  with an alpha map instead of ending in fog, which is what lets the pictures show through
  behind the cars; they are pre-darkened and softened, so they never compete with the words.
  The 404 page keeps the gravel-trap picture to itself.
- The cursor looks at the car. Moving it eases a look position that swings the camera a
  little round the car and turns the car towards it (`scenes/garage/Pointer.tsx`), so the
  fixed studio lights reflect across the paint. The body leans as the camera pulls away,
  and a click spins the car about three quarters of a lap. Touch is left out, because a drag already turns the car;
  under reduced motion the cursor does nothing and the camera cuts between cars.
- Timing colours always come with text. Purple means yours or fastest, green free or a
  personal best, and grey taken. Every slot cell has a text name, taken and closed cells
  are hatched, your cells carry a dot, and a legend spells it out. Contrast was checked
  against WCAG AA (text 4.5:1, slot cells and control outlines 3:1).
- The browser checks form input before submission. Booking also checks the selected
  duration against the loaded slot strip. The server still validates every request and
  decides conflicts based on current data; its errors appear in the page's live region.
- Styling is plain CSS. Every colour, typeface, weight, size, space, duration and curve is
  a custom property in `tokens.css`, and the 3D scene reads the same tokens with `cssVar()`.
  The rules live in one partial per part (`styles/components/buttons.css`,
  `styles/home/garage.css`), imported in cascade order by `styles/index.css`. The split from
  the single `base.css` was checked by building before and after: the CSS came out the same.
- Every button is one shape: a solid block with square corners. An earlier timing-plate
  shape cut its right edge with `clip-path`, which also hid the focus ring, and clipped buttons fail the design checks. Hover steps the fill and lifts the block 1px; press
  sinks it. Hover is gated to fine pointers, so a tap on a phone never leaves a button stuck
  in its hover state. Focus is a 2px ring, there at once.
- Console lines go through `lib/log.ts` and start with `[SimRig <area>]`, so one filter in
  the browser console shows everything the app reports.

## The cars and the garage

- Each car has a built-in design in code (`src/scenes/cars`): the four classes' cars share
  one lighting and paint system and can be adjusted in the car lab (`lab.html`). The seed
  now points every car at a model file the team added, and the built-in car is what shows
  while there is none, or when the file fails to load. Each design lofts its body from cross-sections and adds wheels,
  wings and glass as separate parts, merged per material.
- A car can still be shown from a model file. `cars.model_path` names a `.glb` or `.gltf`
  under `frontend/public/models`, and `scenes/cars/gltf.ts` fits it to the bay: turned so
  its long side runs along the turntable, scaled to a car's length, centred and set on the
  floor. Options after a `#` in the path (`rotate`, `length`, `hide`, `paint`, `metal`) put a model
  right without code. Sizes are measured from the vertices, because the bounding boxes of
  quantized files can come out as big as the whole car. A file that fails costs only its
  own bay, which shows the class's built-in car (`garage/ModelCar.tsx`). Steps for the team
  are in `docs/CAR_MODELS.md`.
- Draco-compressed files decode with the decoder in `frontend/public/draco`, so the CSP's
  own-origin rule still holds. The page's `'wasm-unsafe-eval'` covers it, as it covers the
  meshopt decoder.
- A model with no palette keeps its own paint and shows no swatches, so a car with a
  printed livery is not tinted. With a palette, every material named like `paint` shares
  one colour, so a swatch repaints the whole body at once. Paint ignores any vertex colours
  baked into the file, which tinted a silver Carrera GT's roof yellow-green, and `#metal=`
  sets how metallic it looks (the file's body was authored flat black with no metal).
- A model car's bay stays empty until its file has loaded, and stays dark otherwise, so a section never shows a different car first. A model that finishes loading while its
  section is on screen rolls into its bay; scrolling to a car never does, because the
  camera already travels to it.
- Tone mapping is Neutral rather than ACES, which washed the paint colours out. Each car's
  light is set on its own materials as the camera passes, because the scene's environment
  intensity overrides a material's own and would light every car the same.
- The camera travels along the row on a critically damped spring that follows the scroll, and the drag on the
  turntable follows the pointer one to one, then keeps the flick's speed and slows to a
  stop. Both are interruptible, which keyframes are not.
- The floor has its own dim, even environment map. drei's `MeshReflectorMaterial` mixes the
  reflection into the floor's diffuse colour, and the scene's environment intensity
  overrides the floor's own, which lit the floor grey. Its reflection renders at 512 px (256
  on phones); it is blurred, so it looks the same and costs a quarter.
- There is no adaptive quality yet. The plan leaves quality tiers and drei's
  `PerformanceMonitor` for later; the device pixel ratio is capped at 2 (1.5 on phones) as
  planned.

## Left for after the deadline

Telemetry Theatre and ghost laps, Drift Lab, Legends cards, the 3D rig floor and Pit Wall,
the entry-ticket animation, sound, post-processing and GSAP, quality tiers and Lite mode.
The schema already has `tracks.centreline_path`, `reference_laps.ghost_path`,
`cars.model_path` and `cars.palette` for them.
