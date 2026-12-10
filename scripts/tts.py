#!/usr/bin/env python3
"""
Narration for a story: one mp3 per scene, plus the word timings the captions
need to light up in sync.

    python3 scripts/tts.py public/story/libydaq.json

Reads the story JSON, synthesises every scene that has a `line`, and writes
public/story/<id>.timings.json:

    {"s1": {"duration": 6.4, "speechStart": 0.5, "speechEnd": 5.9,
            "words": [{"w": "في", "t": 0.5, "d": 0.22}, ...]}}

Why the estimate: the Arabic neural voices on this endpoint report sentence
boundaries, not word boundaries, so word times are distributed across the
measured speech window by syllable weight (long words take longer, punctuation
holds a beat). The captions only need each word to light within ~100 ms, and a
proportional split over a measured window is comfortably inside that.

Needs: edge-tts (pip install edge-tts), ffmpeg, ffprobe. No API key.
"""
import asyncio
import json
import os
import re
import subprocess
import sys

VOICE = os.environ.get("STORY_VOICE", "ar-EG-ShakirNeural")
RATE = os.environ.get("STORY_RATE", "-6%")
ALT_VOICE = os.environ.get("STORY_ALT_VOICE", "ar-EG-SalmaNeural")
LEAD = 0.45   # silence before the voice starts, so the cut lands first
TAIL = 0.6    # breathing room after the last word

ARABIC_MARKS = re.compile(r"[\u064B-\u0652\u0670\u0640]")


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def duration_of(path):
    out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path])
    return float(out.stdout.strip())


def speech_window(path, total):
    """First and last moment there is sound in the file, from silencedetect."""
    out = run(["ffmpeg", "-hide_banner", "-i", path, "-af", "silencedetect=n=-38dB:d=0.06", "-f", "null", "-"])
    text = out.stderr
    starts = [float(m) for m in re.findall(r"silence_end: ([\d.]+)", text)]
    ends = [float(m) for m in re.findall(r"silence_start: ([\d.]+)", text)]
    begin = starts[0] if starts else 0.0
    end = total
    # a trailing silence is a silence_start with no matching silence_end
    trailing = [e for e in ends if e > begin + 0.1]
    if trailing and trailing[-1] > begin + 0.2:
        end = trailing[-1]
    if end - begin < 0.4:
        begin, end = 0.0, total
    return begin, min(end, total)


def word_weight(word):
    clean = ARABIC_MARKS.sub("", word)
    letters = len(re.findall(r"[\u0621-\u064A]", clean))
    weight = 1.0 + max(0, letters - 2) * 0.42
    if re.search(r"[،,]$", word):
        weight += 1.1
    if re.search(r"[.!?؟]$", word):
        weight += 1.8
    if re.search(r"[:：]$", word):
        weight += 1.3
    if len(clean) <= 2:  # في، من، لو: short particles pass quickly
        weight *= 0.8
    return weight


def split_words(line):
    return [w for w in re.split(r"\s+", line.strip()) if w]


async def synth(text, out_path, voice=None):
    import edge_tts

    communicate = edge_tts.Communicate(text, voice or VOICE, rate=RATE)
    with open(out_path, "wb") as handle:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                handle.write(chunk["data"])


def synth_with_retry(text, out_path, attempts=5):
    """The endpoint drops connections under load; back off, then try the other voice."""
    import time

    last = None
    for i in range(attempts):
        voice = VOICE if i < 3 else (ALT_VOICE or VOICE)
        try:
            asyncio.run(synth(text, out_path, voice))
            if os.path.getsize(out_path) > 2000:
                return
        except Exception as exc:  # noqa: BLE001 - any transport failure is worth one more try
            last = exc
        time.sleep(3 + i * 3)
    raise SystemExit(f"TTS failed for {out_path}: {last}")


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    story_path = sys.argv[1]
    story = json.load(open(story_path, encoding="utf-8"))
    story_id = story["id"]
    audio_dir = os.path.join("public", story["audioDir"])
    os.makedirs(audio_dir, exist_ok=True)

    timings = {}
    for scene in story["scenes"]:
        line = scene.get("line")
        scene_id = scene["id"]
        if not line:
            timings[scene_id] = {
                "duration": float(story.get("outroSeconds", 2.5)),
                "speechStart": 0.0,
                "speechEnd": 0.0,
                "words": [],
            }
            continue

        out_path = os.path.join(audio_dir, f"{scene_id}.mp3")
        if not (os.path.exists(out_path) and os.path.getsize(out_path) > 2000):
            synth_with_retry(line, out_path)
        total = duration_of(out_path)
        begin, end = speech_window(out_path, total)

        words = split_words(line)
        weights = [word_weight(w) for w in words]
        span = max(0.3, end - begin)
        scale = span / sum(weights)
        t = begin
        timed = []
        for word, weight in zip(words, weights):
            d = weight * scale
            timed.append({"w": word, "t": round(LEAD + t, 3), "d": round(d, 3)})
            t += d

        timings[scene_id] = {
            "duration": round(LEAD + end + TAIL, 3),
            "speechStart": round(LEAD + begin, 3),
            "speechEnd": round(LEAD + end, 3),
            "words": timed,
        }
        print(f"{scene_id}: {timings[scene_id]['duration']:.2f}s  ({len(words)} words)", flush=True)
        import time as _t

        _t.sleep(1.2)

    out_json = os.path.join(os.path.dirname(story_path), f"{story_id}.timings.json")
    with open(out_json, "w", encoding="utf-8") as handle:
        json.dump(timings, handle, ensure_ascii=False, indent=1)
    total = sum(v["duration"] for v in timings.values())
    print(f"wrote {out_json}; story is {total:.1f}s")


if __name__ == "__main__":
    main()
