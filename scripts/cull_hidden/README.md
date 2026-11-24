# Cutting hidden triangles out of the car models

The race camera looks at every car from the same direction: it is orthographic, the cars only
slide along the road and their wheels turn. So a triangle the camera cannot see in one place it
cannot see anywhere, and the bundled model files carry a lot of those: engines under closed
covers, the underside, the inside of the far side, the far-side wheels. These scripts find them
and take them out of the files' index buffers. Vertex data, textures and materials stay byte for
byte the same, so a car's fitted size, paint and wheel rig do not change.

```bash
npm install                    # here, once (meshoptimizer); frontend/ needs its own install too
python -m flask --app backend.app run          # in another terminal, for the cars' model paths
node scripts/cull_hidden/run.mjs <folder with the original .glb files>
```

It writes the cut files to `frontend/public/models` only if every check passes. A run takes
about two hours on a laptop's integrated GPU. `SMOKE=1` tries the pipeline in a few minutes
(its coarse result fails the check, on purpose). `CHROME` points at the browser if it is not on
the `PATH`; `CHROME_FLAGS` defaults to `--use-angle=gl --ignore-gpu-blocklist`, which uses the
real GPU when headless on Linux. `SIMRIG_API` changes the Flask address.

## What counts as seen

`page.js` draws each car exactly as the app fits it (`adaptGltf`, then the race's quarter turn),
far finer than the screen, giving each triangle its own colour, and records every triangle that
shows. It errs towards keeping:

- Only opaque surfaces hide anything. Glass, lenses and other blended parts never do.
- In the body pass the wheels hide nothing either, since they turn. Then the wheels are turned
  through a full revolution (up to 360 steps), and whatever of them shows at any angle stays.
- A surface within 1 to 2 mm behind the nearest hiding surface counts as seen, and the hiding
  surfaces are shrunk by 1 to 2 pixels of the fine render, so what sits just behind an edge or
  in a crack stays too.
- Every tile is drawn at four sub-pixel offsets, and `run.mjs` keeps the union of six runs at
  500 to 4000 pixels a metre. The largest the race ever draws a car is 53 pixels a metre
  (16rem tall at 1.5 device pixels, over 7.25 m of road).
- The wheel rig needs a triangle on every wheel, so each far-side wheel keeps one (it shows
  nowhere). Two meshes the rig cuts by connected parts stay whole (`cull.mjs`).

## The check

Before anything is written, `run.mjs` draws every car from the original and from the cut file
with the same lights, wheels at 72 and 90 angles, at 53 pixels a metre and at four times that,
and compares the pictures. A single differing pixel stops the run.

The direction is the race camera's (`frontend/src/scenes/HomeScene.tsx`). If the camera moves,
or the cars are shown from another side (a garage, a turntable), cut the files again from the
originals, or use the originals.

The originals of the four bundled files are in git history before the commit that cut them:

```bash
mkdir -p /tmp/originals
git ls-tree --name-only 3e06c77 frontend/public/models/ | grep '\.glb$' | while read -r path; do
  git show "3e06c77:$path" > "/tmp/originals/$(basename "$path")"
done
node scripts/cull_hidden/run.mjs /tmp/originals
```
