"""The landing's three lifters: one rep each as alpha WebP frames.

    .venv/bin/python lifters.py --out DIR            all frames
    .venv/bin/python lifters.py --out DIR --still    start and far point only

All three are shot by the same camera, so the bodies are the same size and
the feet share a line. Prints the numbers `src/lib/marketing/landing/hero.ts`
needs (frame count, width, height, `k`).
"""
import argparse
import os

import numpy as np
from PIL import Image

from exercises import LIFTS, overhead
from figure import Figure
from render import check, farthest, timeline
from studio import Studio

SETS = {"squat": "back-squat", "push-press": "push-press", "rdl": "rdl"}
W, H = 1100, 1240  # the shared camera's frame, before cropping
SCALE = 0.83  # of the render, so the squat stands 720 px high
EVERY = {"squat": 1, "push-press": 2, "rdl": 2}  # the side lifters skip frames
AIR, FOOT = 10, 60  # pixels kept around the figure, and below the feet for the shadow


def one_rep(us):
    """The rep without its holds (a scrubbed hold is dead scroll), closed."""
    keep = np.r_[True, np.diff(us) != 0]
    return np.r_[us[keep], us[0]]


def soft_shadow(im, sigma=3.0, floor=5):
    """Smooth the shadow's render noise, which is most of a frame's weight.

    Alpha is stored lossless: a lower `alpha_quality` puts steps in the shadow.
    """
    f = np.array(im)
    a = f[..., 3].astype(float)
    ground = (f[..., :3].max(-1) < 6) | (a == 0)
    t = np.arange(-9, 10)
    g = np.exp(-(t**2) / (2 * sigma**2))
    g /= g.sum()

    def blur(x):
        for ax in (0, 1):
            x = np.apply_along_axis(np.convolve, ax, x, g, "same")
        return x

    smooth = blur(np.where(ground, a, 0)) / np.maximum(blur(ground.astype(float)), 1e-3)
    f[..., 3] = np.where(ground, np.clip(smooth - floor, 0, 255), a).round()
    f[f[..., 3] == 0] = 0
    return Image.fromarray(f)


def ease(n):
    s = np.linspace(0, 1, n)
    return s**3 * (10 - 15 * s + 6 * s**2)


def rep_poses(fig, slug, us):
    """Poses of one rep and the index of its far point."""
    if slug != "push-press":
        us = one_rep(us)
        return [LIFTS[slug]["pose"](fig, u) for u in us], farthest(slug, us)
    # The clip opens while the bar is still coming down. Here the rep starts
    # and ends at rest, with the bar on the shoulders and the legs straight.
    dip = [overhead(fig, 0.0, d) for d in ease(12)[:-1]]
    press = [LIFTS[slug]["pose"](fig, u) for u in ease(30) * 2 - 1]
    down = [overhead(fig, d, 0.0) for d in 1 - ease(18)[1:]]
    return dip + press + down, len(dip + press) - 1


def studio(fig, slug, light, poses):
    st = Studio(fig, slug, light, 32)
    pts = []
    for p in poses[::6]:
        st.set(p, p.vertices())
        pts.append(st.extent())
    return st, np.concatenate(pts)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--light", default="grafit", choices=["grafit", "glas"])
    ap.add_argument("--quality", type=int, default=72)
    ap.add_argument("--still", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    fig, reps, room = Figure(), {}, []
    for key, slug in SETS.items():
        LIFTS[slug].get("prepare", lambda f: None)(fig)
        us = timeline(slug)
        check(slug, fig, us)
        reps[key] = rep_poses(fig, slug, us)
        room.append(studio(fig, slug, a.light, reps[key][0])[1])
    room, tall = np.concatenate(room), None
    for key, slug in SETS.items():
        poses, far = reps[key]
        st, _ = studio(fig, slug, a.light, poses)
        st.frame(room, W, H, foot=0.05)
        frames = []
        tmp = os.path.join(a.out, "_.png")
        for i in [0, far] if a.still else [*range(0, len(poses) - 1, EVERY[key]), len(poses) - 1]:
            st.set(poses[i], poses[i].vertices())
            st.render(tmp)
            frames.append(np.asarray(Image.open(tmp).convert("RGBA")))
        os.remove(tmp)
        solid = np.max([f[..., 3] for f in frames], axis=0) > 250  # the figure, not its shadow
        y, x = np.where(solid)
        x0, x1, y0, y1 = x.min() - AIR, x.max() + AIR, y.min() - AIR, y.max() + FOOT
        assert min(x0, y0) >= 0 and x1 <= W and y1 <= H, "figuren rammer kanten"
        w, h = x1 - x0, y1 - y0
        yy, xx = np.mgrid[0:h, 0:w]
        # The shadow fades before the crop's edge, or it would end in a line.
        fade = 0.6
        for edge, reach in ((xx, 110), (w - 1 - xx, 110), (h - 1 - yy, 55)):
            t = np.clip(edge / reach, 0, 1)
            fade = fade * t * t * (3 - 2 * t)
        for i, f in enumerate(frames):
            f = f[y0:y1, x0:x1].copy()
            # Shadow pixels are black and see-through; the figure's own soft
            # edge is not, and keeps its alpha.
            shadow = f[..., :3].max(-1) < 6
            f[..., 3] = np.where(shadow, f[..., 3] * fade, f[..., 3])
            im = soft_shadow(Image.fromarray(f).resize((round(w * SCALE), round(h * SCALE)), Image.LANCZOS))
            im.save(os.path.join(a.out, f"{key}-{i + 1:03d}.webp"), quality=a.quality, method=6, alpha_quality=100)
            if i == 0:
                im.save(os.path.join(a.out, f"{key}-poster.webp"), quality=88, method=6)
        tall = tall or h
        print(f"{key}: frameCount {len(frames)}, width {im.width}, height {im.height}, k {h / tall:.3f}", flush=True)


if __name__ == "__main__":
    main()
