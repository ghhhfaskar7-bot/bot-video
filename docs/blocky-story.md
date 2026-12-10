# The blocky story engine

A story is a list of scenes. Each scene is one environment, one cast, one
sequence of camera shots and one narration line, and each scene renders as its
own composition and its own mp4. The workflow renders one scene per CI job and
concatenates, so a story's length costs runners instead of wall clock: the first
story is nine scenes and 50 seconds, and it renders in about the time of its
longest scene.

```
public/story/<id>.json          the story: scenes, staging, lines, camera
public/story/<id>.timings.json  narration timings, written by scripts/tts.py
public/audio/story/<id>/*.mp3   one clip per scene
src/story/                      the engine
```

## Making a story

1. Write `public/story/<id>.json` (copy `libydaq.json`). Scenes are objects:
   - `env`: `street` | `room` | `beach` | `fair`
   - `mood`: `night` | `lamplight` | `dusk` | `day` | `goldenhour` | `fairnight`
   - `state`: staging for the environment, e.g. `doorOpen`, `underLight`,
     `underShadow`, `lampOn`, `porchLight`, `bulb`, `clock` (minutes past midnight)
   - `shots`: camera shots. Each has `from`, `to`, `look`, `lookTo`, `fov`,
     `focus` (metres, for the depth of field), `shake` (handheld amplitude) and
     `frames` (how long the shot holds; the last one runs to the end).
   - `actors`: blocky characters. `pose` (`stand`, `reach`, `guard`, `fear`,
     `hand-on-door`, `sit`, `walk`, `turn-away`), `expression` (`neutral`,
     `scared`, `sad`, `angry`, `surprised`, `tired`, `smirk`, `blank`),
     `palette`, `hair`, `accessory`, and `shadowOnly` for a character that is
     never seen and only casts a shadow.
   - `line`: the narration, Egyptian Arabic. Leave it out for a silent scene.
   - `sfx`: `{at, type}` cues relative to the scene start (`knock` for now).
2. `python3 scripts/tts.py public/story/<id>.json` — writes the mp3s and the
   word timings. Needs `pip install edge-tts`, ffmpeg and ffprobe. No API key.
   It skips any clip that already exists, so it is safe to re-run.
3. Add the story to `src/story/registry.ts` (two imports and two entries).
4. `node scripts/render-story.mjs` or dispatch `render-story.yml`.

## What is where

| file | what it does |
| --- | --- |
| `src/story/Scene.tsx` | one scene: canvas, environment, cast, camera, post, captions, audio |
| `src/story/envs/*.tsx` | street, room, beach, fair |
| `src/story/actor.tsx` | the blocky actors: proportions, poses, hair, accessories |
| `src/story/textures.ts` | every surface drawn on a canvas: faces, planks, plaster, brick, cobbles, sand, facades, the clock |
| `src/story/lighting.tsx` | one lighting rig per mood, plus the sky dome and the env map |
| `src/story/camera.tsx` | shot list to camera transform, with deterministic handheld shake |
| `src/story/captions.tsx` | the word-by-word caption and the outro card |
| `src/story/post.tsx` | contact shadows, depth of field, bloom, FXAA |
| `scripts/music.mjs` | the score: drone, air, sparse music box, knock cues |
| `scripts/story-cues.mjs` | per-scene sound cues to absolute times on the finished cut |

## Captions

The caption shows two or three words at a time, in Cairo 800, right to left, and
the word being spoken is lit yellow and pushed up six percent. Word times come
from the narration: `scripts/tts.py` measures the speech window of each clip
with `silencedetect` and distributes it across the words by syllable weight,
with punctuation holding a beat. The Arabic voices on the TTS endpoint report
sentence boundaries, not word boundaries, so this is the honest version of the
same thing, and it is within a frame or two per word.

## Cost

At 576x1024 with the `fast` budget a frame costs about a third of a second on a
runner, so a six second scene is roughly four minutes of rendering; nine of them
in parallel is one scene's wait. The `full` budget (2048 shadow map, heavier
post) is one input away and roughly triples that.
