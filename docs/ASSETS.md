# Assets

Every file the app shows that we did not write as code, where it came from, its licence and
how it was produced. All of them are served from our own origin; nothing loads from a CDN.

| File | Source | Licence | How it was made |
| --- | --- | --- | --- |
| `frontend/public/models/car.glb` (1.8 MB) | [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), Khronos glTF Sample Assets, by Eric Chadwick, Darmstadt Graphics Group GmbH, 2024. Based on [Free Concept Car 004](https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e) by Unity Fan (CC0) | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). The Khronos and 3D Commerce logos are excluded from the licence, so we removed them | `python scripts/prep_car.py CarConcept.glb frontend/public/models/car.glb` (see below) |
| `frontend/src/scenes/models/CarModel.tsx` | Generated from `car.glb` by gltfjsx 6.5.3, then edited | Ours | `npx gltfjsx@6.5.3 car.glb --types --shadows` |
| `frontend/public/env/studio.hdr` (1K, 1.7 MB) | [Studio Small 03](https://polyhaven.com/a/studio_small_03) by Sergej Majboroda, Poly Haven. Copied from the `pmndrs/drei-assets` GitHub repository, which mirrors Poly Haven's 1K file | [CC0](https://polyhaven.com/license) | Downloaded once at build time and committed; drei's presets are not used |
| `frontend/public/posters/car.avif` (25 KB), `car-portrait.avif` (12 KB) | Screenshots of our own turntable | Ours | Headless Chrome at 1600 x 1000 and 390 x 844 (2x), page chrome hidden, converted to AVIF at quality 55 |
| `frontend/public/favicon.svg` | Drawn for SimRig: five start lights | Ours | Hand-written SVG |
| Saira (variable, width and weight axes) | [Omnibus-Type](https://github.com/Omnibus-Type/Saira) via `@fontsource-variable/saira` | SIL Open Font License 1.1 | Bundled into `dist/assets` by Vite |
| Martian Mono (variable) | [Evil Martians](https://github.com/evilmartians/mono) via `@fontsource-variable/martian-mono` | SIL Open Font License 1.1 | Bundled into `dist/assets` by Vite |

## Reference laps (seed data)

| Track | Driver | Season | Lap | Source |
| --- | --- | --- | --- | --- |
| Monza | VER | 2025 | 1:18.792 (78792 ms) | [Formula 1, 2025 Italian GP qualifying](https://www.formula1.com/en/results/2025/races/1268/italy/qualifying) |
| Spa-Francorchamps | NOR | 2025 | 1:40.562 (100562 ms) | [FIA, 2025 Belgian GP qualifying report](https://www.fia.com/news/f1-norris-takes-belgium-pole-ahead-piastri-and-leclerc) |
| Suzuka | VER | 2025 | 1:26.983 (86983 ms) | [Formula 1, 2025 Japanese GP qualifying](https://www.formula1.com/en/results/2025/races/1256/japan/qualifying) |

All three are pole position laps. Formula 1 and F1 are trademarks of Formula One Licensing
BV; SimRig is a student project with no affiliation.

## What `scripts/prep_car.py` changes

1. Unpacks the source `.glb` with glTF Transform.
2. Drops the `KHR_materials_variants` extension; the variant-only materials are then unused and
   pruned.
3. Removes the Khronos logo texture from every emissive slot. Those parts sampled black from it
   anyway, except the steering-wheel emblem, which loses the logo.
4. Replaces the number plate texture with a dark plate reading SIMRIG (drawn with Saira).
5. Replaces the tyre sidewall colour texture (two logos on flat dark grey) with its flat grey,
   and flattens the two logos out of the sidewall normal map.
6. Runs the plan's optimize command, which compresses the geometry with meshopt and the
   textures to WebP at 2048 px at most, with palette merging and instancing off.

Adding another car later takes the same two commands (prep, then gltfjsx), a row in the
`cars` table with its `model_path` and `palette`, and a credit for the author here and on
`/credits`.
