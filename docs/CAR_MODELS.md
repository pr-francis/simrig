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
| `paint` | The swatches or finish target the wrong parts, or none. The name, or part of the name, of the paint material (default `paint`). | `#paint=Body_Main` |
| `finish` | `gloss` for solid paint, `metallic` for a broader coloured reflection. Without this option the four bundled assets use their garage presets and other imports keep their authored finish. Use `authored` to opt a bundled car out. Works without a palette. | `#paint=Body_Main&finish=metallic` |
| `metal` | Override the selected material's base metalness, from 0 to 1. Works with or without a finish. | `#metal=0.35` |

Join options with `&`: `/models/my-gt-car.glb#rotate=180&length=4.5&hide=Shadow`.

## Paint and reflections

The BMW's paint has a roughness texture, but the file multiplies its green channel by
0.084. Even at white, that makes the silver panels nearly mirror-smooth *underneath*
the lacquer. Hard reflections from both layers compete with the livery and panel seams.
The garage finish keeps the texture and gives the base a wider highlight than
the coat. Metallic paint represents the combined reflection of many unresolved flakes;
there is no screen-sized glitter or added noise in the panel normals.

The garage and lab use the same reflection lighting. A softened studio photograph supplies
fill; two broad, feathered softboxes define the shoulders and doors. Both are fixed as
the camera moves. To check a change, compare the same swatch at the same turntable angle,
then drag from a front three-quarter view towards a side view. The lacquer highlight
should travel across the fender without a second hard stripe or a flashing point.

For imports, `finish` only affects the slots selected by `paint`. Authored colour, normal,
roughness and metalness textures and any existing clearcoat stay in place. A palette overrides
the slot's colour factor and disables vertex tint, but still multiplies any colour texture.
Leave `palette` at `NULL` for printed liveries. Glass, wheels and trim keep their own materials.

The four bundled paint slots are keyed by asset URL in `scenes/cars/gltf.ts`, so older
databases get the same finishes without updating rows or running `init-db`. Explicit
URL options still win.

## Window glass

Imported cabin glass uses a thin, forward-rendered dielectric layer. It takes its
reflection from the same image-based studio probe as the paint, uses an IOR of 1.52,
and becomes more reflective towards the silhouette. Only the outward face draws, so a
closed windshield shell does not stack the tint twice. Tail-light and headlight covers
keep their authored materials.

This intentionally avoids three.js scene transmission. At the whole-car scale, a
screen-space refraction pass adds cost and sorting problems but little useful detail;
the interior, transparent tint, IBL reflection and Fresnel edge provide the important
depth cues. The models and their normals are unchanged.

Criterion has not published a glass-shader implementation that we could verify. The
relevant documented decision in [*A Look Under the Hood of Need for Speed: Hot
Pursuit*](https://dl.acm.org/doi/10.1145/2019001.2019096) is that cars were
forward-rendered and image-based-lit so they remained integrated with the changing
environment. A [Criterion technical interview](https://www.digitalfoundry.net/articles/digitalfoundry-needforspeed-tech-interview?page=2)
describes the same hybrid forward/deferred split. That architecture—not proprietary
code—is what the garage follows.

For implementation details, the [Frostbite PBR course notes](https://media.contentapi.ea.com/content/dam/eacom/frostbite/files/course-notes-moving-frostbite-to-pbr-v32.pdf)
provide the IOR-to-Fresnel model. The maintained, community reverse-engineering project
[Assetto Corsa Custom Shaders Patch](https://github.com/ac-custom-shaders-patch/acc-extension-config/blob/master/config/cars/common/materials_glass.ini)
documents the same IOR/Fresnel approach for automotive glazing. It is useful
independent corroboration, not Criterion source.

References:

- [Need for Speed: The Run vehicle art breakdown](https://automayt.github.io/speedhunters-archive/2011/11/behind_the_scenes_creating_cars_need_for_speed_run/) shows separate surface shaders and a range of gloss, satin, matte and carbon finishes. It does not publish the complete shaders.
- [Nick Sagall, *Lighting and Materials in Forza Motorsport 5* (GDC 2014)](https://www.gdcvault.com/play/1020556/Lighting-and-Materials-in-Forza) discusses a consistent lighting and shader pipeline across a large catalogue. Our practical takeaway was to compare materials under one shared studio rig.
- [Yibo Liu, *Physically-Based Calibration: Accurate Material Production in Forza Horizon 4* (GDC 2019 slides)](https://www.gdcvault.com/play/1026360/Physically-Based-Calibration-Accurate-Material) compares real and virtual multi-angle readings in Lab colour space. The emphasis is on fitting the shader's inputs, not prescribing one shader. Here we compare fixed camera angles under the same lighting; without physical readings these presets are not manufacturer calibrations.
- [Epic's Automotive Materials Pack, “Car Paint”](https://dev.epicgames.com/documentation/en-us/unreal-engine/automotive-materials-pack-in-unreal-engine#carpaint) treats undercoat flakes, lacquer gloss and orange peel as separate controls. We keep the lacquer smooth instead of introducing dimples to suggest metal.
- [Günther et al., *Efficient Acquisition and Realistic Rendering of Car Paint*](https://www.sci.utah.edu/~wald/Publications/2005/CarPaint/carpaint.pdf) separates the fitted reflectance from spatial sparkle. At the website's whole-car viewing distance, highlight width matters more than individual flakes.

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
