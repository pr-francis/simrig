# Assets

Every file the app shows that we did not write as code, where it came from, its licence and
how it was produced. All of them are served from our own origin; nothing loads from a CDN.

| File | Source | Licence | How it was made |
| --- | --- | --- | --- |
| The four cars (`frontend/src/scenes/cars/`) | Designed and built in code for SimRig: bodies lofted from cross-sections, wheels, wings and paint as three.js geometry and shaders | Ours | TypeScript; no model files |
| `frontend/public/posters/{formula,gt,prototype,concept}.avif` and `-portrait.avif` (2 to 12 KB each) | Stills of our own garage, one per car | Ours | Headless Chrome at 1440 x 900 and 390 x 844 under reduced motion, page chrome hidden, converted to AVIF at quality 52 |
| `frontend/public/env/studio.hdr` (1K, 1.7 MB) | [Studio Small 03](https://polyhaven.com/a/studio_small_03) by Sergej Majboroda, Poly Haven. Copied from the `pmndrs/drei-assets` GitHub repository, which mirrors Poly Haven's 1K file | [CC0](https://polyhaven.com/license) | Downloaded once at build time and committed; drei's presets are not used |
| `frontend/public/draco/` (decoder, 250 KB) | Google's Draco decoder as three.js ships it (`three/examples/jsm/libs/draco/gltf`) | [Apache 2.0](https://github.com/google/draco/blob/main/LICENSE) | Copied unchanged, so Draco-compressed model files decode without a CDN |
| `frontend/public/assets/moments/` (iris-opens) | The iris-opens moment files (`moments.js`, `lib.js`), used for the "How booking works" section | As supplied; no licence file came with them | Copied unchanged |
| `frontend/public/favicon.svg` | Drawn for SimRig: five start lights | Ours | Hand-written SVG |
| Saira (variable, width and weight axes) | [Omnibus-Type](https://github.com/Omnibus-Type/Saira) via `@fontsource-variable/saira` | SIL Open Font License 1.1 | Bundled into `dist/assets` by Vite |
| Martian Mono (variable) | [Evil Martians](https://github.com/evilmartians/mono) via `@fontsource-variable/martian-mono` | SIL Open Font License 1.1 | Bundled into `dist/assets` by Vite |

Earlier builds showed "Car Concept" from the Khronos glTF Sample Assets (CC-BY 4.0). It was
removed when the garage's own cars replaced it; git history keeps it.

## Reference laps (seed data)

| Track | Driver | Season | Lap | Source |
| --- | --- | --- | --- | --- |
| Monza | VER | 2025 | 1:18.792 (78792 ms) | [Formula 1, 2025 Italian GP qualifying](https://www.formula1.com/en/results/2025/races/1268/italy/qualifying) |
| Spa-Francorchamps | NOR | 2025 | 1:40.562 (100562 ms) | [FIA, 2025 Belgian GP qualifying report](https://www.fia.com/news/f1-norris-takes-belgium-pole-ahead-piastri-and-leclerc) |
| Suzuka | VER | 2025 | 1:26.983 (86983 ms) | [Formula 1, 2025 Japanese GP qualifying](https://www.formula1.com/en/results/2025/races/1256/japan/qualifying) |

All three are pole position laps. Formula 1 and F1 are trademarks of Formula One Licensing
BV; SimRig is a student project with no affiliation.

## Car model files the team adds

A model file shown in place of a built-in car goes in `frontend/public/models/`, as
`docs/CAR_MODELS.md` describes. Each one gets a row here (file, author and source, licence,
what was changed, such as compression) and a line in the 3D cars section of `/credits`.

The seed names these four. Each one's author, source and licence still has to be copied in
from the licence that came with the file (a Sketchfab download has it in `license.txt` or on
the model's page), here and on `/credits`.

| File | Car in the seed | Source and licence | How it was made |
| --- | --- | --- | --- |
| `f1rb16b_v44.glb` | Formula Hybrid | from the file's licence | as downloaded |
| `2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb` | GT3 | from the file's licence | as downloaded |
| `2021_lamborghini_countach_lpi_800-4.glb` | LMP2 | from the file's licence | as downloaded |
| `porsche-carrera-gt-980/scene.gltf` | Concept GT | from the file's licence | as downloaded |
