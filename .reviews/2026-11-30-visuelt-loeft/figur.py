"""Bager figuren til to billeder med rigtig gennemsigtighed.

Kilden er ét mørkt billede på sort. At lægge det på fladen med
mix-blend-mode: screen er det samme som at lægge hvid oven på med
billedets lysstyrke som dækning: screen(b, s) = b + s(1 - b). Derfor kan
blandingen bages ind i billedet, og siden behøver hverken blend, filter
eller maske (som er usikre på tværs af lag i iOS-WebView).

  figur-grafit.webp  figurens egne farver over en blød maske af figuren
  figur-glas.webp    hvid, dækning = lysstyrke efter brightness(2.5)
                     contrast(.92), som i billederne fra 30.11.2026

Kør: python3 figur.py   (fra denne mappe; kræver Pillow og numpy)
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
OUT = HERE.parent.parent / "public" / "figur"
src = np.asarray(Image.open(HERE / "img" / "figur-grafit.png").convert("RGB")).astype(np.float32) / 255
peak = src.max(axis=2)
# Baggrunden er næsten sort, ikke sort. Det niveau trækkes fra, så
# billedets kant ikke kan ses på fladen.
floor = float(np.percentile(peak, 20)) + 0.012


def lift(a, lo):
    return np.clip((a - lo) / (1 - lo), 0, 1)


def save(rgb, alpha, name, alpha_quality):
    rgba = np.dstack([np.clip(rgb, 0, 1), alpha[..., None]])
    # Dækningen gemmes med tab (alpha_quality); tabsfri fylder tre gange mere.
    Image.fromarray((rgba * 255).round().astype(np.uint8), "RGBA").save(
        OUT / name, "WEBP", quality=68, alpha_quality=alpha_quality, method=6
    )


# Grafit: figuren er mørk, så lysstyrken alene giver en meget lav dækning,
# og den tåler ikke komprimering (pletter i de mørke partier). Dækningen
# løftes derfor til en blød maske af figuren, og detaljen bliver i farven:
# farve x dækning giver stadig kilden.
a = lift(peak, floor)
mask = Image.fromarray((np.clip(a * 5, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))
cover = np.maximum(a, np.asarray(mask).astype(np.float32) / 255)
save(lift(src, floor) / np.maximum(cover, 1e-3)[..., None], cover, "figur-grafit.webp", 60)

# Glas: brightness(2.5) og contrast(.92) på lysstyrken, hvid farve.
tone = lambda s: (np.clip(2.5 * s, 0, 1) - 0.5) * 0.92 + 0.5
lum = src @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
save(np.ones_like(src), lift(tone(lum), float(tone(np.float32(floor)))), "figur-glas.webp", 55)
print("floor", round(floor, 4), [(p.name, p.stat().st_size) for p in sorted(OUT.glob("*.webp"))])
