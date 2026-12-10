# BlockyTown: 3D rendered from code, in the cloud

A low-poly blocky town, built entirely from code with three.js inside a Remotion
composition, rendered on GitHub Actions with no GPU.

## What is in here

| File | What it does |
| --- | --- |
| `src/town/Town.tsx` | The composition: `ThreeCanvas`, lights, camera move, DOM overlay |
| `src/town/layout.ts` | The town itself: buildings, trees, cars, lamps, clouds, road |
| `src/town/blocks.tsx` | The meshes: buildings, trees, cars, lamps, clouds, the character |
| `src/town/rng.ts` | Seeded random numbers, so the town is identical in every frame |

Composition id `BlockyTown`, 1080x1920, 30 fps, 210 frames (7s), no audio.

## Why it renders without a GPU

three.js needs WebGL. GitHub's runners have no GPU, so the render passes
`--gl=swangle`, which Remotion turns into Chrome flags
`--use-gl=angle --use-angle=swiftshader`. SwiftShader is Chromium's software
rasteriser: it runs the same WebGL 2.0 pipeline on the CPU.

`--gl=angle` (the desktop default in Remotion 4) fails on Actions because there
is no GPU to talk to. `--gl=swangle` is the one that works.

The composition logs the backend it got, so the render log always shows it:

```
[town] webgl WebGL 2.0 (OpenGL ES 3.0 Chromium) | ANGLE (Google, Vulkan 1.3.0
(SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)
```

## Render it

Locally (needs Chrome, no GPU needed):

```bash
npx remotion render src/index.ts BlockyTown out/town.mp4 --gl=swangle --concurrency=4 --timeout=180000
npx remotion still src/index.ts BlockyTown out/town-still.png --frame=120 --gl=swangle
```

In the cloud: the `render-town` workflow. It takes `job_id`, `composition`,
`still_frame` and `concurrency`, and uploads `out/town.mp4`, `out/town-still.png`
and `out/info.txt` as the artifact `town-<job_id>`.

## Rules for anything added later

Every animated value is a pure function of the frame number. Remotion renders
frames out of order and in parallel, so reading the previous frame, `Date.now()`,
`Math.random()` or any mutable state gives you a video that flickers or differs
between runs. Use `useCurrentFrame()` and `src/town/rng.ts`.

Keep the material count and the mesh count low. Software rasterisation is
CPU-bound: `MeshLambertMaterial` and one canvas texture per building is far
cheaper than `MeshStandardMaterial` and hundreds of window meshes. Shadow maps
are off on purpose; contact shadows are a single alpha-blended plane.
