"""MoveKit clips in the graphite look: same motion, new light. Colour work only.

    .venv/bin/python regrade.py --out DIR machine-leg-press kettlebell-row
    .venv/bin/python regrade.py --out DIR --all --jobs 5    the whole library, resumable

The subject is cut out with macOS' own subject lift (`subject.swift`), the
cut is snapped to the picture's edges, the red muscles are turned back to
clay, and the tone is matched to the 20 rendered lifts. Writes six files per
clip plus a line in `report.jsonl` with the numbers the checks use.
"""
import argparse
import json
import multiprocessing as mp
import os
import shutil
import subprocess
import tempfile
import threading

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "../..")
FPS = 30
LIMIT_KB = 600
CARD, POOL = np.array([13, 15, 17], np.float32), np.array([44, 48, 53], np.float32)
FORMATS = {"": (1280, 708), "-portrait": (720, 1280)}
f32 = np.float32


# Clips where the vote on still pixels lights the floor under the body or blackens a part: judged by eye, run without it.
NO_VOTE = set(
    """
    snatch-grip-high-pull bodyweight-knee-push-ups dumbbell-feet-elevated-glute-bridge press-sit-up sit-up barbell-glute-bridge wide-push-up
    dumbbell-single-leg-hip-thrust dumbbell-row-unilateral floor-press seated-wrist-flexor-stretch frog-pump prone-y-t-raises dumbbell-situp dead-bug
    stability-ball-leg-curl diamond-push-ups decline-push-up 90-90-hip-switches open-book-rotation cable-single-leg-laying-leg-curl
    plyometric-kettlebell-push-up incline-push-up-depth-jump v-up kettlebell-turkish-get-up dumbbell-turkish-get-up turkish-get-up man-maker
    machine-leg-press abdominals-stretch-variation-one towel-slide-leg-curl archer-push-up frog-rock-backs fire-hydrants kickstand-dumbbell-romanian-deadlift
    dumbbell-goblet-bulgarian-split-squat dumbbell-deadlift assisted-pistol-squat pendulum-squat-v-squat hammer-strength-iso-lateral-row
    dumbbell-single-arm-chest-press single-leg-step-down dumbbell-bulgarian-split-squat dumbbell-stiff-leg-deadlift cable-pull-through band-pull-through
    chest-supported-t-bar-row single-arm-tricep-extension dumbbell-skullcrusher half-kneeling-hip-flexor-rock battle-ropes dumbbell-superman heel-and-toe-walks
    """.split()
)


def size_of(src):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", src], capture_output=True, text=True, check=True)
    return tuple(int(v) for v in r.stdout.strip().strip(",").split(",")[:2])


def planes(pipe, h, w, *more):
    """Whole frames off a pipe, one array each, so they can be let go one by one."""
    out = []
    while True:
        f = np.empty((h, w, *more), np.uint8)
        if pipe.readinto(memoryview(f).cast("B")) < f.nbytes:
            return out
        out.append(f)


def read(src, w, h):
    p = subprocess.Popen(["ffmpeg", "-nostdin", "-v", "error", "-i", src, "-vf", f"fps={FPS}", "-f", "rawvideo", "-pix_fmt", "bgra", "-"], stdout=subprocess.PIPE)
    frames = planes(p.stdout, h, w, 4)
    assert p.wait() == 0 and frames, "klippet kan ikke læses"
    return frames


def subjects(frames):
    h, w, _ = frames[0].shape
    p = subprocess.Popen([os.path.join(HERE, ".cache/subject"), str(w), str(h)], stdin=subprocess.PIPE, stdout=subprocess.PIPE)

    def feed():
        for f in frames:
            p.stdin.write(f)
        p.stdin.close()

    threading.Thread(target=feed, daemon=True).start()
    masks = planes(p.stdout, h, w)
    assert p.wait() == 0 and len(masks) == len(frames), "motivmasken fejlede"
    return masks


def box(x, r):
    return nd.uniform_filter(x, 2 * r + 1, mode="nearest")


def guided(guide, x, r, eps):
    """Smooth `x`, but let it change only where `guide` does."""
    mg, mx = box(guide, r), box(x, r)
    a = (box(guide * x, r) - mg * mx) / (box(guide * guide, r) - mg * mg + eps)
    return box(a, r) * guide + box(mx - a * mg, r)


def clay_of(frame):
    """Brightness with the red muscles painted back to clay, and where they were."""
    b, g, r = (frame[..., i].astype(f32) / 255 for i in range(3))
    red = np.clip((r - np.maximum(g, b)) * 2.4, 0, 1)
    red = nd.gaussian_filter(red, 1.5)
    return (0.3 * r + 0.59 * g + 0.11 * b) * (1 - red) + r * 0.66 * red, red


def backdrop(frames, masks):
    """The empty studio: the mean of every pixel while nothing stands there."""
    total, weight = np.zeros(masks[0].shape, f32), np.zeros(masks[0].shape, f32)
    for i in range(0, len(frames), max(1, len(frames) // 24)):
        free = nd.minimum_filter(255 - masks[i], 25) > 250
        light = frames[i][..., 1].astype(f32) / 255  # green: the backdrop is neutral
        free &= light > 0.72  # not a machine the mask missed
        total += light * free
        weight += free
    s = 40
    fill = nd.gaussian_filter(total, s) / np.maximum(nd.gaussian_filter(weight, s), 1e-4)
    known = weight > 0
    fill = np.where(nd.gaussian_filter(weight, s) > 1e-3, fill, np.median(total[known] / weight[known]))
    return np.clip(fill, 0.5, 1).astype(f32)


def habit(frames, masks):
    """What each pixel shows most of the time, and how often the lift called that the subject."""
    pick = range(0, len(frames), max(1, len(frames) // 24))
    seen = np.stack([(clay_of(frames[i])[0] * 255).astype(np.uint8) for i in pick])
    usual = np.median(seen, axis=0).astype(f32)
    same = np.abs(seen - usual) < 8
    vote = (same & np.stack([masks[i] > 128 for i in pick])).sum(0) / np.maximum(same.sum(0), 1)
    return usual / 255, np.where(same.mean(0) > 0.4, vote, 0.5).astype(f32)


def settle(mask, own, clay, bg, usual=None, vote=None):
    """The lift made steady: `mask` is the median of three frames, `own` this frame's."""
    # A fast hand is in one frame only: where the two disagree, the picture decides.
    d = 1 - clay / bg
    mask = np.where((mask > 0.5) != (own > 0.5), d > 0.12, mask > 0.5)
    if vote is None:
        return mask
    # A still pixel gets the same answer in every frame.
    still = box(np.abs(clay - usual), 2) < 0.02
    mask |= nd.binary_opening(still & (vote > np.where(d > 0.1, 0.35, 0.6)), iterations=3)
    return mask & ~nd.binary_opening(still & (vote < 0.4) & (d < 0.05), iterations=3)


def crisp(areas, slope, least, size, even=None):
    """The connected areas of at least `size` pixels whose outline is a real edge,
    and, given `even`, where that picture is flat."""
    lab, n = nd.label(areas)
    if not n:
        return areas
    rim = lab * (areas & ~nd.binary_erosion(areas))
    k = range(1, n + 1)
    big = np.bincount(lab.ravel(), minlength=n + 1)[1:] >= size
    keep = big & (nd.mean(slope, rim, k) > least)
    if even is not None:
        keep &= nd.standard_deviation(even, lab, k) < np.where(np.bincount(lab.ravel(), minlength=n + 1)[1:] > 1200, 0.05, 0.022)
    return np.isin(lab, 1 + np.where(keep)[0])


def matte(clay, red, mask, bg):
    d = 1 - clay / bg
    slope = nd.maximum_filter(nd.gaussian_gradient_magnitude(clay, 1.0), 5)
    solid = mask.copy()
    # Frames, cables and bars the subject lift leaves out: darker than any shadow's edge.
    solid |= crisp((d > 0.22) & ~solid, slope, 0.045, 60)
    # Daylight between limbs: the backdrop itself, with a hard edge around it.
    gap = crisp(solid & (d < 0.045) & (nd.maximum_filter(red, 15) < 0.04), slope, 0.06, 30, even=d)
    solid = nd.binary_opening(solid & ~gap, iterations=1) | (solid & ~gap & (d > 0.2))
    a = guided(clay, solid.astype(f32), 5, 2e-4)
    # Only the outline is open to doubt.
    near = nd.gaussian_filter(solid.astype(f32), 2.5)
    a = np.where(near > 0.97, 1, np.where(near < 0.03, 0, a))
    return np.clip((a - 0.12) / 0.76, 0, 1).astype(f32)


def ground(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(f32)
    dx, dy = (x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1
    edge = np.clip(1 - np.maximum(abs(dx), abs(dy)), 0, 1)
    g = np.exp(-((dx / 0.55) ** 2) - ((dy / 0.62) ** 2)) * np.clip(edge / 0.45, 0, 1) ** 1.5
    return CARD + (POOL - CARD) * g[..., None]


def place(suffix, seen, w, h):
    """Crop (in source pixels) and where it lands in the format's frame."""
    W, H = FORMATS[suffix]
    if not suffix:
        return (0, 0, w, h), (0, 0, W, H)
    y, x = np.where(seen)
    pad = 0.025 * w
    x0, x1 = max(0, x.min() - pad), min(w, x.max() + pad)
    y0, y1 = max(0, y.min() - pad), min(h, y.max() + pad)
    s = min(W / (x1 - x0), 0.86 * H / (y1 - y0), 1.45)
    cw, ch = round((x1 - x0) * s), round((y1 - y0) * s)
    return (x0, y0, x1, y1), ((W - cw) // 2, round((H - ch) * 0.56), cw, ch)


def regrade(slug, out):
    src = os.path.join(ROOT, "MoveKit", f"{slug}.mp4")
    w, h = size_of(src)
    frames = read(src, w, h)
    raw = subjects(frames)
    n = len(frames)
    bg = backdrop(frames, raw)
    usual, vote = (None, None) if slug in NO_VOTE else habit(frames, raw)
    alphas, tones, shades = (np.empty((n, h, w), np.uint8) for _ in range(3))
    for i in range(n):
        # The lift is made per frame; the median of three takes out single-frame slips.
        mask = np.median([raw[max(0, i - 1)], raw[i], raw[min(n - 1, i + 1)]], axis=0).astype(f32) / 255
        clay, red = clay_of(frames[i])
        frames[i] = None
        mask = settle(mask, raw[i] / 255, clay, bg, usual, vote)
        a = matte(clay, red, mask, bg)
        fore = np.clip((clay - (1 - a) * bg) / np.maximum(a, 0.15), 0, 1)  # the backdrop taken out of the outline
        fore = np.where(a > 0.98, clay, np.minimum(fore, box(np.where(a > 0.98, clay, 0), 4) / np.maximum(box((a > 0.98).astype(f32), 4), 0.05) + 0.06))
        calm = guided(fore, fore, 4, 1.2e-3)  # drawn muscle fibres fade, forms stay
        alphas[i] = (a * 255).round()
        tones[i] = (np.clip(0.75 * calm + 0.25 * fore, 0, 1) * 255).round()
        # The floor's shadow, measured beside the subject only: its edge and the red glow are not shadow.
        free = ((nd.maximum_filter(a, 7) < 0.02) & (nd.maximum_filter(red, 7) < 0.02)).astype(f32)
        shade = nd.gaussian_filter((1 - clay / bg) * free, 5) / np.maximum(nd.gaussian_filter(free, 5), 0.02)
        shades[i] = (np.clip(shade - 0.02, 0, 1) * (1 - a) * 255).round()
    del frames, raw
    body = np.concatenate([tones[i][alphas[i] > 250][::29] for i in range(0, n, max(1, n // 20))])
    lo, mid, hi = np.percentile(body, [4, 50, 97])
    lut = np.interp(np.arange(256), [0, lo, mid, hi, 255], [16, 30, 80, 168, 190]).astype(f32)  # the 20 lifts' own spread
    seen = nd.binary_opening((alphas > 128).mean(0) > 0, iterations=2)
    tmp = tempfile.mkdtemp(prefix=f"{slug}-", dir=os.path.join(HERE, ".cache"))
    kb = {}
    try:
        for suffix, (W, H) in FORMATS.items():
            crop, (px, py, cw, ch) = place(suffix, seen, w, h)
            back = ground(W, H)
            # A subject the source cuts off fades out instead of ending in a line.
            fade = np.ones((ch, 1), f32)
            if suffix and seen[-3:].any():
                fade[:, 0] = np.clip(np.arange(ch, 0, -1) / (0.05 * ch), 0, 1)
            grain = np.random.default_rng(1).uniform(-0.5, 0.5, (H, W, 1)).astype(f32)
            enc = encoder(os.path.join(tmp, f"master{suffix}.mkv"), W, H)
            for i in range(n):
                a, t, s = (np.asarray(Image.fromarray(x[i]).resize((cw, ch), Image.LANCZOS, box=crop), f32) for x in (alphas, tones, shades))
                pic = back.copy()
                view = pic[py : py + ch, px : px + cw]
                view *= 1 - 1.6 * np.clip(s / 255, 0, 0.4)[..., None]
                fig = np.interp(t, np.arange(256), lut).astype(f32)[..., None] * np.array([0.975, 1, 1.02], f32)
                k = (a / 255 * fade)[..., None]
                view[:] = view * (1 - k) + fig * k
                pic = (pic + grain).round().clip(0, 255).astype(np.uint8)
                enc.stdin.write(pic.tobytes())
                if i == min(FPS, n - 1):
                    Image.fromarray(pic).save(os.path.join(out, f"{slug}{suffix}-poster.jpg"), quality=86, optimize=True, progressive=True)
            enc.stdin.close()
            assert enc.wait() == 0
            kb |= deliver(os.path.join(tmp, f"master{suffix}.mkv"), os.path.join(out, slug + suffix))
    finally:
        shutil.rmtree(tmp)
    return dict(slug=slug, frames=n, **measure(alphas, tones, bg), kb=kb)


def measure(alphas, tones, bg):
    """What tends to go wrong, as numbers: a flickering outline, old backdrop left in the subject, a poor loop."""
    small = (alphas[:, ::4, ::4] > 128)
    area = small.mean((1, 2))
    # Pixels that switch and switch back within two frames are flicker, not motion.
    blink = ((small[1:-1] != small[:-2]) & (small[1:-1] != small[2:])).mean((1, 2)) / max(area.mean(), 1e-6)
    step = np.abs(np.diff(area)) / max(area.mean(), 1e-6)
    glow = max(((tones[i, ::4, ::4] > 0.965 * 255 * bg[::4, ::4]) & (alphas[i, ::4, ::4] > 200)).mean() for i in range(0, len(tones), 6)) / max(area.mean(), 1e-6)
    change = [float(np.abs(tones[i, ::8, ::8].astype(int) - tones[i - 1, ::8, ::8]).mean()) for i in range(len(tones))]
    return dict(area=round(float(area.mean()), 4), blink=round(float(np.percentile(blink, 99)), 4), step=round(float(step.max()), 4), glow=round(float(glow), 4), seam=round(change[0] / max(max(change[1:]), 1e-6), 2))


def encoder(path, W, H):
    return subprocess.Popen(["ffmpeg", "-nostdin", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "6", path], stdin=subprocess.PIPE)


def deliver(master, base):
    tag = ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-an"]
    kb = {}
    for ext, (crfs, opts) in {
        "mp4": ((26, 29, 32), ["-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-movflags", "+faststart"]),
        "webm": ((38, 43, 48), ["-c:v", "libvpx-vp9", "-b:v", "0", "-row-mt", "1", "-deadline", "good", "-cpu-used", "3"]),
    }.items():
        for crf in crfs:
            subprocess.run(["ffmpeg", "-nostdin", "-y", "-v", "error", "-i", master, *opts, "-crf", str(crf), *tag, f"{base}.{ext}"], check=True)
            size = os.path.getsize(f"{base}.{ext}") // 1024
            if size <= LIMIT_KB:
                break
        kb[os.path.basename(base) + "." + ext] = size
    return kb


def job(args):
    slug, out = args
    try:
        r = regrade(slug, out)
    except Exception as e:  # one bad clip must not stop the night's run
        return dict(slug=slug, error=f"{type(e).__name__}: {e}")
    with open(os.path.join(out, "report.jsonl"), "a") as f:
        f.write(json.dumps(r) + "\n")
    return r


def library():
    clips = json.load(open(os.path.join(ROOT, "scripts/movekit-manifest.json")))["clips"]
    return sorted(c["clip"] for c in clips if c["library"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("slugs", nargs="*")
    ap.add_argument("--out", required=True)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--jobs", type=int, default=4)
    a = ap.parse_args()
    if os.path.realpath(a.out).startswith(os.path.realpath(os.path.join(ROOT, "public"))):
        raise SystemExit("Skriver ikke i public/.")
    os.makedirs(a.out, exist_ok=True)
    log = os.path.join(a.out, "report.jsonl")
    done = {json.loads(line)["slug"] for line in open(log)} if a.all and os.path.exists(log) else set()
    todo = [(s, a.out) for s in (library() if a.all else a.slugs) if s not in done]
    with mp.get_context("spawn").Pool(a.jobs, maxtasksperchild=4) as pool:
        for i, r in enumerate(pool.imap_unordered(job, todo), 1):
            print(f"{i}/{len(todo)}", json.dumps(r, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
