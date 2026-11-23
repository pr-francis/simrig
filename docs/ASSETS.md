# Assets

Every file the app shows that we did not write as code, where it came from, its licence and
how it was produced. All of them are served from our own origin; nothing loads from a CDN.

| File | Source | Licence | How it was made |
| --- | --- | --- | --- |
| The built-in cars (`frontend/src/scenes/cars/`), which stand in for any car whose model file fails | Designed and built in code for SimRig: bodies lofted from cross-sections, wheels, wings and paint as three.js geometry and shaders | Ours | TypeScript; no model files |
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

All four of the seed's cars use model files, shown one per section of the home page. All are
Sketchfab downloads whose licence and author are recorded in the file's own metadata. Each was
compressed with glTF Transform (command in `docs/CAR_MODELS.md`: meshopt geometry, WebP
textures at 2048 px at most), and nothing else was changed in the file. The Porsche's paint
was authored flat black, so the seed gives it a silver, carmine and basalt palette and
`#metal=0.55`, which the app applies when it draws the car.

| File | Car in the seed | Source and author | Licence | How it was made |
| --- | --- | --- | --- | --- |
| `2004_porsche_carrera_gt.glb` | Porsche Carrera GT | [2004 Porsche Carrera GT](https://sketchfab.com/3d-models/2004-porsche-carrera-gt-a43be10ac0174dc0a35984c2d41d4058) by Ddiaz Design | [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/) | Compressed, 18.1 MB to 2.5 MB |
| `2005_pagani_zonda_f.glb` | Pagani Zonda F | [2005 Pagani Zonda F](https://sketchfab.com/3d-models/2005-pagani-zonda-f-708ee246211244a88aa3c36f0f21f4df) by Ddiaz Design | [CC BY-NC-SA 4.0](http://creativecommons.org/licenses/by-nc-sa/4.0/) | Compressed, 3.5 MB to 0.9 MB |
| `2005_bmw_m3_e46_gtr_-_nfs_most_wanted.glb` | BMW M3 GTR | [2005 BMW M3 E46 GTR - NFS Most Wanted](https://sketchfab.com/3d-models/2005-bmw-m3-e46-gtr-nfs-most-wanted-2999936a393340c0a389c6bd31961a63) by Ddiaz Design | [CC BY-NC-SA 4.0](http://creativecommons.org/licenses/by-nc-sa/4.0/) | Compressed, 6.0 MB to 1.1 MB |
| `2021_lamborghini_countach_lpi_800-4.glb` | Lamborghini Countach | [2021 Lamborghini Countach LPI 800-4](https://sketchfab.com/3d-models/2021-lamborghini-countach-lpi-800-4-d76b94884432422b966d1a7f8815afb5) by Lexyc16 | [CC BY-NC 4.0](http://creativecommons.org/licenses/by-nc/4.0/) | Compressed, 14.3 MB to 1.9 MB |

The BMW, Zonda and Lamborghini licences are non-commercial, which suits a coursework project
but rules out commercial use. The BMW's and the Zonda's share-alike term means the compressed
files in this repository stay under CC BY-NC-SA 4.0 as well.

## Pictures

Concept images supplied by the team for SimRig, from the project's `artifacts/` folder, resized
and converted to WebP (nothing else was changed). They are served from `frontend/public/images/`.

| File | Used for | How it was made |
| --- | --- | --- |
| `rig-single.webp`, `rig-triple.webp`, `rig-vr.webp` (640 px wide) | The picture beside each rig on the home page's day board, by its setup | Cropped to the rig from the single-screen, triple-screen and VR concept images |
| `backdrop-rigs.webp`, `backdrop-board.webp`, `backdrop-booking.webp` (1600 px) | The home page's background, one per section, crossfading behind the 3D cars | The single-screen rig, VR rig and cockpit images (and the chase image for the hero), resized, lightly blurred and darkened so they stay atmosphere |
| `closing-arena.webp` (1920 px), `closing-arena-portrait.webp` (900 px) | The home page's closing screen | The arena image, resized; the portrait file is the cockpit image |
| `not-found-gravel.webp` (1920 px), `not-found-gravel-portrait.webp` | The 404 page ("Off track") | The night gravel-trap image, resized; the portrait file is its right-hand crop |
| `hero-chase.webp` (1920 px) | The hero's picture: it covers the hero while the first car's model loads, and stays in place of the 3D view without WebGL. `backdrop-hero.webp` is the same picture, lightly blurred, so the poster fades into its own background | The night chase image, resized |
