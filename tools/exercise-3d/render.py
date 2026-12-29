"""Render exercise loops: phases from the seed -> frames -> webm, mp4, poster.

    .venv/bin/python render.py back-squat bench            both formats, Grafit
    .venv/bin/python render.py bench --check               technique checks only
    .venv/bin/python render.py bench --still --light glas  stills, no video

Files land in --out (default .reviews/2026-12-28-exercise-3d/klip), never in
public/exercise-demos.
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import time

import numpy as np
from PIL import Image

from exercises import LIFTS
from figure import HERE, Figure

ROOT = os.path.dirname(os.path.dirname(HERE))
SEED = os.path.join(ROOT, "supabase/seed-exercises-phases.sql")
FPS = 30
LIMIT_KB = 400
FORMATS = {  # suffix: width, height, share of the height kept free below
    "": (1280, 708, 0.0),
    "-portrait": (720, 1280, 0.10),
}


def phases(slug):
    sql = open(SEED, encoding="utf8").read()
    for body, name in re.findall(r"\$\$(\[.*?\])\$\$::jsonb\s*where slug = '([^']+)'", sql, re.S):
        if name == slug:
            return [p["duration_ms"] for p in json.loads(body)]
    raise SystemExit(f"{slug} har ingen phases i {SEED}")


def timeline(slug):
    """`u` for every frame of the loop's own part. Speed is zero at every
    knot, so the loop closes without a jump."""
    lift, ms = LIFTS[slug], phases(slug)
    for d in ms:
        assert d * FPS % 1000 == 0, f"{slug}: {d} ms er ikke et helt antal billeder"
    if "knots" in lift:
        knots, total = lift["knots"], sum(ms)
    else:
        path = lift["path"]
        assert len(path) % len(ms) == 0, f"{slug}: {len(ms)} faser i seed, {len(path)} i path"
        ends = np.cumsum(ms * (len(path) // len(ms)))
        total = int(ends[-1])
        knots = [(int(t), u) for t, u in zip(ends, path)]
    wrap = lift.get("wrap", 0)  # what `u` has grown by when the loop starts over
    knots = [(knots[-1][0] - total, knots[-1][1] - wrap)] + list(knots) + [(knots[0][0] + total, knots[0][1] + wrap)]
    t, out = np.arange(total * FPS // 1000) * 1000 / FPS, []
    for x in t:
        (t0, u0), (t1, u1) = next((a, b) for a, b in zip(knots, knots[1:]) if a[0] <= x + 1e-6 < b[0])
        s = (x - t0) / (t1 - t0)
        out.append(u0 + (u1 - u0) * s**3 * (10 - 15 * s + 6 * s**2))
    return np.round(out, 6)


def farthest(slug, us):
    """First frame at the far point; the poster is taken there."""
    return int(np.argmax(us >= LIFTS[slug].get("far", us.max())))


def check(slug, fig, us):
    lift = LIFTS[slug]
    poses = [lift["pose"](fig, u) for u in us]
    for p, u in zip(poses, us):
        p.u = u
    ok = True
    for name, (v, lo, hi) in lift["check"](poses, farthest(slug, us)).items():
        good = lo <= v <= hi
        ok &= good
        print(f"  {'ok  ' if good else 'FEJL'} {name}: {v:.1f} (krav {lo} til {hi})")
    if not ok:
        raise SystemExit(f"{slug}: teknikkravene holder ikke, så der renderes ikke")
    return poses


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", *args], check=True)


def encode(frames, base):
    """Best quality that stays under the limit."""
    src = ["-framerate", str(FPS), "-i", os.path.join(frames, "%04d.png")]
    vf = ["-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p"]
    tag = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-an"]
    codecs = {
        "mp4": (range(17, 34, 2), ["-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-tune", "animation", "-movflags", "+faststart"]),
        "webm": (range(24, 46, 3), ["-c:v", "libvpx-vp9", "-b:v", "0", "-row-mt", "1", "-deadline", "good", "-cpu-used", "2"]),
    }
    size = {}
    for ext, (crfs, opts) in codecs.items():
        for crf in crfs:
            ffmpeg(*src, *vf, *opts, "-crf", str(crf), *tag, f"{base}.{ext}")
            size[ext] = os.path.getsize(f"{base}.{ext}") / 1024
            if size[ext] < LIMIT_KB * 0.95:
                break
        assert size[ext] < LIMIT_KB, f"{base}.{ext} er {size[ext]:.0f} KB"
    return size


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slugs", nargs="+", choices=list(LIFTS))
    ap.add_argument("--out", default=os.path.join(ROOT, ".reviews/2026-12-28-exercise-3d/klip"))
    ap.add_argument("--light", default="grafit", choices=["grafit", "glas"])
    ap.add_argument("--samples", type=int, default=32)
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--still", action="store_true", help="kun start og yderpunkt")
    a = ap.parse_args()
    if os.path.realpath(a.out).startswith(os.path.realpath(os.path.join(ROOT, "public"))):
        raise SystemExit("Piloten skriver ikke i public/.")
    fig = Figure()
    for slug in a.slugs:
        us = timeline(slug)
        print(f"{slug}: {len(us)} billeder pr. gentagelse, {len(us) * LIFTS[slug]['reps'] / FPS:.2f} sek. loop")
        LIFTS[slug].get("prepare", lambda f: None)(fig)
        poses = check(slug, fig, us)
        if not a.check:
            shoot(slug, fig, us, poses, a)


def shoot(slug, fig, us, poses, a):
    from studio import Studio

    os.makedirs(a.out, exist_ok=True)
    st = Studio(fig, slug, a.light, a.samples)
    far = farthest(slug, us)
    pts = []
    for i in sorted({0, far, *range(0, len(us), 6)}):
        st.set(poses[i], poses[i].vertices())
        pts.append(st.extent())
    pts = np.concatenate(pts)
    tmp = os.path.join(HERE, ".cache", "frames")
    for suffix, (w, h, foot) in FORMATS.items():
        begin = time.time()
        folder = os.path.join(tmp, f"{slug}{suffix}-{a.light}")
        shutil.rmtree(folder, ignore_errors=True)
        os.makedirs(folder)
        st.frame(pts, w, h, foot=foot)
        done = {}  # a held position is rendered once
        n = len(us)
        for i in [0, far] if a.still else range(n):
            target = os.path.join(folder, f"{i:04d}.png")
            if us[i] in done:
                shutil.copy(done[us[i]], target)
                continue
            st.set(poses[i], poses[i].vertices())
            st.render(target)
            Image.fromarray(st.compose(np.asarray(Image.open(target).convert("RGBA")).astype(float))).save(target)
            done[us[i]] = target
        base = os.path.join(a.out, slug + suffix + ("" if a.light == "grafit" else f"-{a.light}"))
        poster = Image.open(os.path.join(folder, f"{far:04d}.png")).convert("RGB")
        if a.still:
            poster.save(f"{base}-far.png")
            shutil.copy(os.path.join(folder, "0000.png"), f"{base}-start.png")
            continue
        poster.save(f"{base}-poster.jpg", quality=88, optimize=True, progressive=True)
        for r in range(1, LIFTS[slug]["reps"]):
            for i in range(n):
                shutil.copy(os.path.join(folder, f"{i:04d}.png"), os.path.join(folder, f"{r * n + i:04d}.png"))
        spent = time.time() - begin
        size = encode(folder, base)
        print(f"  {slug}{suffix}: {len(done)} renderede billeder på {spent:.0f} sek., webm {size['webm']:.0f} KB, mp4 {size['mp4']:.0f} KB", flush=True)


if __name__ == "__main__":
    main()
