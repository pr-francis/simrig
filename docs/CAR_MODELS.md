# Showing your own car models

Every car in the garage is built in code from its class's design until the `cars` table
gives it a model file. Then that file is drawn in the car's bay instead, fitted to the
turntable automatically. The home page shows a car in each section after the welcome one: the first, third and
fourth rows, with the second parked between them for the camera to pass (`STORY_CARS` in
`pages/HomePage.tsx`). The built-in car stays as the fallback, so a file that fails to
load costs only its own bay.

## The four steps

1. Copy the file into `frontend/public/models/`, for example
   `frontend/public/models/my-car.glb`. A `.gltf` that comes with a `.bin` and a textures
   folder keeps them together in a folder of its own, such as
   `frontend/public/models/my-car/scene.gltf`.
2. In `backend/seed.sql`, set the car's row in the `cars` insert:

   ```sql
   INSERT INTO cars (id, name, class, model_path, palette) VALUES
     (1, 'Formula Hybrid', 'Formula',   NULL,                               '["#e10600", "#15151e", "#f2f2f2"]'),
     (2, 'My GT car',      'GT',        '/models/my-gt-car.glb#rotate=180', NULL),
     (3, 'LMP2',           'Prototype', NULL,                               '["#0090ff", "#0b0d12", "#ffffff"]'),
     (4, 'My road car',    'Road',      '/models/my-car/scene.gltf',        NULL);
   ```

   Keep the ids 1 to 4. The seeded laps point at cars by id, so they move to whichever car
   now holds that id. A fifth car gets id 5 and a row of its own.
3. Load the seed again. This resets the database to the seed and demo data.

   ```bash
   python -m flask --app backend.app init-db
   ```

4. Reload the page. The dev server (`npm --prefix frontend run dev`) serves new files in
   `public/` at once. For the one-server demo, build again first with
   `npm --prefix frontend run build`, which copies them into `frontend/dist`.

## What each column does

| Column | For a model car |
| --- | --- |
| `name` | The name in the car's caption beside the page, the leaderboards and the booking pictures. |
| `class` | `Formula`, `GT`, `Prototype` or `Road`; any other word counts as `Road`. It sets how far the camera stands, and which built-in car shows if the file fails. |
| `model_path` | The file's address under `frontend/public`, so it starts with `/models/`. Options go after a `#` (next section). |
| `palette` | `NULL` keeps the model's own paint and hides the swatches. A JSON list of up to three colours, such as `'["#d50000", "#c9c6bd", "#3a3c40"]'`, repaints the model's paint and shows the swatches; the first colour is the one it starts in. Leave a car with a printed livery at `NULL`, because repainting tints the livery too. |

## Options after the `#`

| Option | Use it when | Example |
| --- | --- | --- |
| `rotate` | The car faces away from the camera or sideways. Degrees about the vertical. | `#rotate=180` |
| `length` | The car looks too big or too small next to the others. Its real length in metres (default 4.6). | `#length=4.1` |
| `hide` | The file brings a ground plane, a backdrop or a second object, so the car floats or looks tiny. Names, or parts of names, from the console line, separated by commas. | `#hide=Ground,Plane` |
| `paint` | The swatches repaint the wrong parts, or none. The name, or part of the name, of the paint material (default `paint`). | `#paint=Body_Main` |
| `metal` | The repainted body looks flat or plastic. How metallic the paint is, from 0 to 1. Paint also ignores any colour baked into the file's vertices, so a swatch is the body's only colour. | `#metal=0.55` |

Join options with `&`: `/models/my-gt-car.glb#rotate=180&length=4.5&hide=Shadow`.

## Reading the console

Open the browser's developer tools and filter the console by `[SimRig garage]`. Every
model prints one entry when it loads: its size as authored, whether it was turned, its
scale, and which materials the swatches repaint. When the proportions do not look like a
car, the entry adds the biggest parts by name, which is where a `#hide=` name comes from.

A file that fails prints a warning instead, and its bay shows the built-in car. The usual
causes are a `model_path` that does not start with `/models/`, a file name that differs in
upper and lower case, or a database that still holds the old seed (run `init-db` again).

## Formats and file size

`.glb` and `.gltf` load, uncompressed or compressed with meshopt or Draco. The Draco
decoder is in `frontend/public/draco`, so nothing loads from a CDN. KTX2 (Basis) textures
do not load; convert them to WebP with the command below.

A car model straight from a marketplace can weigh 20 to 100 MB, which is slow to load and
too big for GitHub. This command, run with Node, usually brings one under 10 MB and keeps
the paint materials and their names apart for the swatches:

```bash
npx @gltf-transform/cli@4.5.1 optimize my-car-original.glb frontend/public/models/my-car.glb \
  --compress meshopt --texture-compress webp --texture-size 2048 --palette false --instance false
```

## Credits

Check each model's licence before you commit it. Add its author, source and licence to
`docs/ASSETS.md` and to the 3D cars section of `/credits`
(`frontend/src/pages/CreditsPage.tsx`).

## Checking the fitting code

`npm --prefix frontend test` runs the model adapter's tests in Node, with no browser:
scaling, centring, turning, hidden parts, shared paint and instanced wheels
(`frontend/src/scenes/cars/gltf.test.ts`). The adapter itself is
`frontend/src/scenes/cars/gltf.ts`, and the bay that loads it is
`frontend/src/scenes/garage/ModelCar.tsx`.
