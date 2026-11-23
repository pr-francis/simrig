# Performance

## What was measured here, and what it does not tell you

The build workspace has no GPU. Chrome rendered WebGL with SwiftShader, a software
rasteriser on two CPU cores, so its frame times say nothing about the demo laptop's GPU.

| Home turntable, SwiftShader | Frames in 5 s | Mean frame | p95 frame |
| --- | --- | --- | --- |
| 1440 x 900, reflection at 1024 px (before) | 5 | 1225 ms | 1583 ms |
| 1440 x 900, reflection at 512 px (shipped) | 6 | 915 ms | 1167 ms |
| 390 x 844, reflection at 256 px (shipped) | 12 | 431 ms | 500 ms |

The useful part is the main thread. A DevTools trace of the home page shows each animation
frame's JavaScript (React Three Fiber's loop, OrbitControls, three.js issuing draw calls)
taking 3 to 8 ms. The rest of each software frame is rasterising, which a real GPU does in
hardware. So the CPU side fits comfortably inside a 16.7 ms frame; the GPU side has to be
measured on the demo laptop.

## Do this on the demo laptop

1. `npm --prefix frontend run build`, then `flask --app backend.app run`, and open
   http://127.0.0.1:5000 in Chrome.
2. DevTools, Performance panel, record for 5 seconds while the car turns.
3. In the Frames track, check that frames stay under 16.7 ms (60 fps). Note the GPU row.
4. Save the trace (the download button in the Performance panel) into this folder and add one
   line here with the laptop, browser and result.

## Choices that keep the scene cheap

| Choice | Effect |
| --- | --- |
| three.js, React Three Fiber and drei load in their own chunk, only on a route with a scene | Pages without 3D load about 97 KB of gzipped JavaScript instead of about 390 KB |
| The canvas is created once and kept; hidden routes set `frameloop="never"` | No WebGL work off the home page, and no context churn when coming back |
| `frameloop="demand"` when the turntable is paused, the hero is scrolled away or motion is reduced | The GPU idles unless something changes |
| Transmission glass replaced with forward IBL/Fresnel glass | Saves the extra scene render used by screen-space transmission |
| Reflection render target 512 px (256 px on phones) | The blurred reflection looks the same at a quarter of the cost |
| Contact shadows and the environment cube render once (`frames={1}`) | No per-frame shadow or environment passes |
| Device pixel ratio capped at 2, 1.5 on phones | Bounds the pixel count on high-density screens |
| Model compressed with meshopt and WebP, from 11.8 MB to 1.8 MB | Faster download and parse |
| Paint and turntable state read in small leaf components | A paint change draws one frame (56 draw calls in headless Chrome) instead of 149, because the environment and contact shadow are not redrawn |
| The canvas waits for the start lights to finish while the assets download | Shader compilation never stalls the intro animation |

## Sizes

As reported by `vite build` in `build-output.txt`, gzip sizes included.

| Asset | Size |
| --- | --- |
| Main JavaScript (React, router, pages) | 310 KB, 97 KB gzipped |
| 3D JavaScript (three.js, React Three Fiber, drei, scene) | 1.09 MB, 296 KB gzipped |
| CSS | 25 KB, 6 KB gzipped |
| Fonts actually used (Latin subsets) | 137 KB |
| `car.glb` | 1.8 MB |
| `studio.hdr` | 1.7 MB |
| Posters | 25 KB and 12 KB |
