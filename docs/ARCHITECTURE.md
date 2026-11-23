# Where things live, and how to debug them

One file holds one part of the app, named for what it is. This page maps the parts and
says where to look first when something goes wrong.

## Back end (`backend/`)

| File | Holds |
| --- | --- |
| `app.py` | The application factory, security headers (CSP), and serving `frontend/dist` |
| `db.py` | The SQLite connection, write transactions, `init-db` and the demo bookings |
| `schema.sql`, `seed.sql` | The tables, and the data every fresh database starts with |
| `api/auth.py` | Register, log in, log out, the current user |
| `api/catalog.py` | Rigs with their slots, tracks and cars (journey J1) |
| `api/bookings.py` | Creating, cancelling and running bookings, and laps (J2, J3) |
| `api/leaderboard.py` | Best laps per player, derived on every request |
| `api/common.py` | Shared request parsing and error replies |
| `tests/` | One pytest file per journey or concern |

## Front end (`frontend/src/`)

| Folder or file | Holds |
| --- | --- |
| `main.tsx`, `App.tsx` | Start-up, routes, the shell and the one persistent 3D canvas |
| `api.ts` | Every call to `/api`, typed |
| `store.ts` | State shared between pages and the canvas (Zustand) |
| `pages/` | One component per route |
| `components/` | Pieces several pages use: header and footer, slot strip, notices, status tags, the paint swatches (`Garage.tsx`) |
| `components/home/` | The home page, one file per section: `Hero`, `RigsToday`, `Leaderboards`, `BookingSteps`, and `StoryHud` (section dots and the car's caption) |
| `lib/` | Formatting, hooks, the moment loader, `log.ts`, and `story.ts` (scroll position to car index and section fade) |
| `scenes/SceneCanvas.tsx`, `scenes/registry.ts` | The canvas and which route draws which scene |
| `scenes/HomeScene.tsx` | The garage, put together from `scenes/garage/` |
| `scenes/garage/` | `Stage` (lights, floor, fog), `GarageCar` (procedural or model), `ProceduralCar`, `ModelCar`, `Bay` (turntable, shadow, paint, roll-in), `CameraRig` (travels along the row with the scroll), `Turntable` (drag), `Pointer` (cursor), and `controller.ts` and `motion.ts`, the springs and tweens with no React in them |
| `scenes/cars/` | The procedural cars: `loft.ts` builds bodies from cross-sections, `parts.ts` wheels and wings, `materials.ts` paint and light, one file per design (`formula`, `gt`, `prototype`, `concept`), and `gltf.ts`, which fits a model file into a bay |
| `lab/` | Development only: the car lab page (`/lab.html?car=gt&views=front,side`) and the garage's test data with its toggle (`/?cars=worst`) |
| `styles/index.css` | The stylesheet's order: tokens, base, shell, components, pages, home, phone overrides |
| `styles/tokens.css` | Every colour, typeface, size, space, duration and curve |
| `styles/*/` | One file per part, named like the component it styles (`components/buttons.css`, `home/garage.css`) |

`frontend/public/` holds files served as they are: `models/` for car model files,
`posters/` for the hero stills, `images/` for the rig, car and closing pictures, `env/` for the studio light, `draco/` for the Draco decoder
and `assets/moments/` for the booking section's moment, which stays unedited.

## Debugging

| Symptom | Look here |
| --- | --- |
| An API call fails or returns the wrong code | `python -m pytest backend/tests/test_<journey>.py -x`, then the route in `backend/api/` |
| The database looks wrong after editing the seed | `python -m flask --app backend.app init-db` reloads it |
| A car model does not show, or sits wrong | The browser console, filtered by `[SimRig garage]`, and `docs/CAR_MODELS.md` |
| The 3D garage is missing and the poster stays | The console line `[SimRig scene]`; without WebGL the poster is expected |
| A style is wrong | Find the class in `styles/`; files are named after what they style, in cascade order in `styles/index.css` |
| Motion looks wrong | Durations and curves are tokens in `tokens.css`; reduced-motion rules sit beside the rule they soften |
| A procedural car's shape | `npm --prefix frontend run dev`, then `/lab.html?car=gt` (or formula, prototype, concept) |
| The garage with odd data (long names, no palette, one car, no cars) | `npm --prefix frontend run dev`, then `/?cars=worst` (or one, empty); a toggle at the bottom flips between them, and `/?cars=demo` goes back to the database's cars. Development only (`src/lab/garageFixtures.ts`) |

Every console line the app writes starts with `[SimRig <area>]` (`lib/log.ts`), so one
filter shows them all.

## Checks before a commit

```bash
python -m pytest                      # the API and its rules
npm --prefix frontend test            # the model adapter, in Node
npm --prefix frontend run lint        # oxlint
npm --prefix frontend run build       # type-checks every project, then builds
```
