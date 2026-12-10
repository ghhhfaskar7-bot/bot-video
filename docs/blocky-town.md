# BlockyTown: 3D rendered from code, in the cloud

A low-poly blocky town with blocky avatars, built entirely from code with
three.js inside a Remotion composition, rendered on GitHub Actions with no GPU.

## What is in here

| File | What it does |
| --- | --- |
| `src/town/Town.tsx` | The composition: canvas, lights, sky, camera move, DOM overlay |
| `src/town/layout.ts` | The town itself: buildings, props, cars, lamps, clouds, avatars |
| `src/town/blocks.tsx` | The meshes: buildings, trees, cars, lamps, street furniture |
| `src/town/avatars.tsx` | The blocky characters |
| `src/town/textures.ts` | Canvas textures: facades, windows, paving, asphalt, faces, sky env |
| `src/town/post.tsx` | The postprocessing chain |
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

## Light and post

One shadow-casting key light (the sunset) with a 2048 shadow map, a cool fill
from the camera side, a warm bounce off the road, and a PMREM environment made
from a small gradient, so the shaded sides are blue rather than black.

The chain is `postprocessing` driven from `src/town/post.tsx`:

```
scene -> N8AO (contact shadows) -> depth of field -> bloom -> FXAA
```

It is built with the raw `postprocessing` API rather than the React wrapper:
the wrapper creates its composer in an effect, and Remotion advances the frame
before that effect runs, which renders a still blank.

## Two budgets

`src/town/quality.ts` holds the render budget. `fast` is what the cloud render
uses: shadow map 1024, DOF at 0.4 resolution, bloom 5 levels, one AO denoise
iteration, and the small street furniture receives shadows without casting
them. It fits the 45 minute `render-town` timeout on a software rasteriser
(about 12s per frame at concurrency 4).

`full` is the same picture with a 2048 shadow map, DOF at 0.5, six bloom levels
and two AO denoise iterations, for a final piece where a ~40 minute render is
fine. It needs almost the whole timeout, which is why it is not the default.

Pick it per render:

```bash
npx remotion render src/index.ts BlockyTown out/town.mp4 --props='{"quality":"full"}' --gl=swangle
```

or with the `quality` input on the `render-town` workflow.

## Render it

Locally (needs Chrome, no GPU needed):

```bash
npx remotion render src/index.ts BlockyTown out/town.mp4 --gl=swangle --concurrency=4 --timeout=180000
npx remotion still src/index.ts BlockyTown out/town-still.png --frame=200 --gl=swangle
```

In the cloud: the `render-town` workflow. It takes `job_id`, `composition`,
`still_frame` and `concurrency`, and uploads `out/town.mp4`, `out/town-still.png`
and `out/info.txt` as the artifact `town-<job_id>`.

## Rules for anything added later

Every animated value is a pure function of the frame number. Remotion renders
frames out of order and in parallel, so reading the previous frame, `Date.now()`,
`Math.random()` or any mutable state gives you a video that flickers or differs
between runs. Use `useCurrentFrame()` and `src/town/rng.ts`.

Software rasterisation is CPU-bound, so the budget is pixels and passes, not
triangles: one shared box/cylinder/icosahedron geometry, canvas textures instead
of window meshes, one shadow map at 2048, N8AO at half resolution, FXAA instead
of MSAA. Measure with a short render (`--frames=100-111`) before adding a pass.
