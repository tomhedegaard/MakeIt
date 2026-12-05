"""Bager figuren til to billeder med rigtig gennemsigtighed.

Kilden er ét mørkt billede på sort. At lægge det på fladen med
mix-blend-mode: screen er det samme som at lægge hvid oven på med
billedets lysstyrke som dækning: screen(b, s) = b + s(1 - b). Derfor kan
blandingen bages ind i billedet, og siden behøver hverken blend, filter
eller maske (som er usikre på tværs af lag i iOS-WebView).

  figur-grafit.webp  figurens egne farver over en blød maske af figuren
  figur-glas.webp    hvid, dækning = lysstyrke efter brightness(2.5)
                     contrast(.92), som i billederne fra 30.11.2026

To figurer bages på samme måde: den oprindelige (figur-*) og den
kvindelige til landingens hero (figur-kvinde-*). Den kvindelige kilde er
mørkere i kroppen, så dens lys løftes med en gamma, før den bages.

Hendes stang er tyndere end hans i kilden og har en mørk underside, som
forsvinder i Glas. I hero vises hun i 88 % af hans højde, så stangen så
ud til at være halvt så tyk som hans. Derfor tegnes hendes stang om med en
tykkelse, der i hero er den samme som hans (BAR nedenfor): hendes egen
stang strakt på højden, så lyset stadig gør den rund, og med hans stangs
lys som bund, så undersiden ikke forsvinder. Kroppen, der står foran
stangen (hals, hænder), bliver.

Kør: python3 figur.py   (fra denne mappe; kræver Pillow og numpy)
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).parent
OUT = HERE.parent.parent / "public" / "figur"

# (filnavn uden endelse, kilde, gamma på kilden, stang der tegnes om)
SOURCES = [
    ("figur", "figur-grafit.png", 1.0, None),
    ("figur-kvinde", "figur-kvinde-grafit.png", 0.75, "kvinde"),
]

# Hendes stang i kilden: vandret, midte i række 688,5, 27 px tyk, x 115 til
# 1087, bag halsen fra x 480 til 610. Hans stang er 37 px tyk, hvor den ses i hero. Hun står i 88 % af hans
# højde (LandingHero.tsx, h-[88%]), så hendes skal være 37 / 0,88 = 42 px.
BAR = {"kvinde": {"cy": 688.5, "old": 27, "new": 42, "x0": 115, "x1": 1087, "behind": (480, 610)}}


def lift(a, lo):
    return np.clip((a - lo) / (1 - lo), 0, 1)


def save(rgb, alpha, name, alpha_quality):
    rgba = np.dstack([np.clip(rgb, 0, 1), alpha[..., None]])
    # Dækningen gemmes med tab (alpha_quality); tabsfri fylder tre gange mere.
    Image.fromarray((rgba * 255).round().astype(np.uint8), "RGBA").save(
        OUT / name, "WEBP", quality=68, alpha_quality=alpha_quality, method=6
    )


def load(source):
    return np.asarray(Image.open(HERE / "img" / source).convert("RGB")).astype(np.float32) / 255


def bar_profile(n=64):
    """Tværsnittet af hans stang (top til bund), der hvor den ses i hero."""
    src = load("figur-grafit.png")
    peak = src.max(axis=2)
    cols = []
    for x in range(930, 1131, 4):
        rows = np.where(peak[600:720, x] > 0.03)[0] + 600
        top, bottom = rows.min(), rows.max() + 1
        t = np.linspace(top, bottom - 1, n)
        cols.append([np.interp(t, np.arange(top, bottom), src[top:bottom, x, c]) for c in range(3)])
    return np.mean(cols, axis=0).T  # (n, 3)


def morph(mask, size, op):
    img = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(img.filter(op(size))) > 127


def redraw_bar(src, cy, old, new, x0, x1, behind):
    """Tegner stangen om med hans tværsnit og tykkelsen new.

    Det, der står foran stangen, findes som det, der ikke ligner den gamle
    stang: i dens bånd afviger det fra stangens søjle lige ved siden af, og
    uden for båndet er det alt, der ikke er sort. Halsens skyggeside er
    lige så sort som baggrunden, så der, hvor stangen går bag halsen
    (behind), står alt mellem halsens yderste lyse kanter foran, række for
    række. Stangen vokser opad fra sin underkant, så den stadig hviler på
    skuldrene.
    """
    peak = src.max(axis=2)
    H, W = peak.shape
    r_old, r_new = old / 2, new / 2
    cy_new = cy + r_old - r_new
    ys = np.arange(H)[:, None] + 0.5
    xs = np.arange(W)[None, :] + 0.5
    # Med kant og skygge: den gamle underkant og endeflade går et par px ud.
    in_old = (np.abs(ys - cy) <= r_old + 7) & (xs >= x0 - 4) & (xs <= x1 + 6)

    # Rene søjler: stangen er synlig, og der er sort lige over og under den.
    top, bottom = int(cy - r_old), int(cy + r_old) + 1
    above = peak[top - 7 : top - 2].max(axis=0)
    below = peak[bottom + 2 : bottom + 7].max(axis=0)
    clean = np.where((above < 0.03) & (below < 0.03) & (np.arange(W) >= x0 + 4) & (np.arange(W) <= x1 - 4))[0]
    # Den gamle stang i hver søjle, lånt fra nærmeste rene søjle.
    nearest = clean[np.clip(np.searchsorted(clean, np.arange(W)), 0, len(clean) - 1)]
    left = clean[np.clip(np.searchsorted(clean, np.arange(W)) - 1, 0, len(clean) - 1)]
    pick = np.where(np.abs(np.arange(W) - left) < np.abs(np.arange(W) - nearest), left, nearest)
    expected = peak[:, pick]
    old_bar = in_old & (np.abs(peak - expected) < 0.05)
    old_bar[:, clean] = in_old[:, clean]
    # Endefladerne ligner ikke søjlen ved siden af, men intet står foran dem.
    ends = (xs < x0 + 20) | (xs > x1 - 20)
    old_bar |= in_old & ends

    # Foran stangen: alt lyst, der ikke er den gamle stang, uden enkelte
    # pletter og med lukkede huller (hånden er hel).
    front = (peak > 0.03) & ~old_bar
    for y in range(int(cy_new - r_new) - 2, int(cy + r_old) + 3):
        lit = np.where(front[y, behind[0] : behind[1]])[0]
        if len(lit):
            front[y, behind[0] + lit.min() : behind[0] + lit.max() + 1] = True
    front = morph(morph(front, 3, ImageFilter.MinFilter), 3, ImageFilter.MaxFilter)
    front = morph(morph(front, 5, ImageFilter.MaxFilter), 5, ImageFilter.MinFilter)
    front_a = np.asarray(Image.fromarray((front * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255

    # Den nye stang med blød kant og runde ender, som hans.
    # Hendes egen stang strakt fra r_old til r_new (søjlen fra nærmeste rene
    # søjle, der hvor noget står foran), med hans stangs lys som bund.
    rows = np.arange(H, dtype=np.float32)
    sample = np.clip(cy + (rows + 0.5 - cy_new) * (r_old / r_new) - 0.5, 0, H - 1)
    lo = np.floor(sample).astype(int)
    hi = np.minimum(lo + 1, H - 1)
    f = (sample - lo)[:, None, None]
    own = src[lo][:, pick] * (1 - f) + src[hi][:, pick] * f
    profile = bar_profile()
    v = np.clip((ys - (cy_new - r_new)) / new, 0, 1)
    floor = np.stack([np.interp(v[:, 0], np.linspace(0, 1, len(profile)), profile[:, c]) for c in range(3)], -1)
    color = np.maximum(own, floor[:, None, :])
    end = r_new * 0.35
    ex = np.maximum(np.maximum(x0 + end - xs, xs - (x1 - end)), 0) / end
    dist = np.sqrt(ex**2 + ((ys - cy_new) / r_new) ** 2)
    cover = np.clip((1 - dist) * r_new + 0.5, 0, 1)

    # Alt i den gamle stangs bånd, der ikke står foran, er stang eller skygge.
    out = np.where((in_old & ~front)[..., None], 0, src)
    out = out * (1 - cover[..., None]) + color * cover[..., None]
    return out * (1 - front_a[..., None]) + src * front_a[..., None]


def bake(name, source, gamma, bar):
    src = load(source)
    if gamma != 1:
        # Løftet forstærker også støjen i det sorte, og den fylder i filen.
        src = np.where(src.max(axis=2, keepdims=True) < 0.02, 0, src) ** gamma
    if bar:
        src = redraw_bar(src, **BAR[bar])
    peak = src.max(axis=2)
    # Baggrunden er næsten sort, ikke sort. Det niveau trækkes fra, så
    # billedets kant ikke kan ses på fladen.
    floor = float(np.percentile(peak, 20)) + 0.012

    # Grafit: figuren er mørk, så lysstyrken alene giver en meget lav dækning,
    # og den tåler ikke komprimering (pletter i de mørke partier). Dækningen
    # løftes derfor til en blød maske af figuren, og detaljen bliver i farven:
    # farve x dækning giver stadig kilden.
    a = lift(peak, floor)
    mask = Image.fromarray((np.clip(a * 5, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))
    cover = np.maximum(a, np.asarray(mask).astype(np.float32) / 255)
    save(lift(src, floor) / np.maximum(cover, 1e-3)[..., None], cover, f"{name}-grafit.webp", 60)

    # Glas: brightness(2.5) og contrast(.92) på lysstyrken, hvid farve.
    tone = lambda s: (np.clip(2.5 * s, 0, 1) - 0.5) * 0.92 + 0.5
    lum = src @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    save(np.ones_like(src), lift(tone(lum), float(tone(np.float32(floor)))), f"{name}-glas.webp", 55)
    return round(floor, 4)


floors = {entry[0]: bake(*entry) for entry in SOURCES}
print("floor", floors, [(p.name, p.stat().st_size) for p in sorted(OUT.glob("*.webp"))])
