"""Kontrol af de fire skærme: kontrast (WCAG AA), tekststørrelse (min. 12 px) og trykflader (min. 44 px).
Kør: python3 check.py   (kræver Chrome og Pillow). Fejler med exit 1, hvis noget ikke holder."""
import json, re, subprocess, sys, html, os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
BASE = ["--headless=new", "--hide-scrollbars", "--window-size=390,844", "--virtual-time-budget=6000", "--allow-file-access-from-files"]
lum = lambda rgb: sum(k * ((v / 255 / 12.92) if v / 255 <= .03928 else ((v / 255 + .055) / 1.055) ** 2.4) for k, v in zip((.2126, .7152, .0722), rgb))
ratio = lambda a, b: (max(lum(a), lum(b)) + .05) / (min(lum(a), lum(b)) + .05)
bad = 0
for s in ["glas-idag", "glas-hrv", "grafit-idag", "grafit-hrv"]:
    url = f"file://{HERE}/retninger.html?only={s}"
    dom = subprocess.run([CHROME, *BASE, "--dump-dom", url + "&probe=1"], capture_output=True, text=True).stdout
    data = json.loads(html.unescape(re.search(r'<pre id="probe">(.*?)</pre>', dom, re.S).group(1)))
    png = f"/tmp/hq-bg-{s}.png" if not os.environ.get("TMPDIR") else os.path.join(os.environ["TMPDIR"], f"hq-bg-{s}.png")
    subprocess.run([CHROME, *BASE, "--force-device-scale-factor=1", f"--screenshot={png}", url + "&bg=1"], capture_output=True)
    im = Image.open(png).convert("RGB")
    worst = (99, "")
    for t in data["texts"]:
        fg = tuple(int(float(v)) for v in re.findall(r"[\d.]+", t["color"])[:3])
        box = im.crop((int(t["x"]), int(t["y"]), int(t["x"] + t["w"]) + 1, int(t["y"] + t["h"]) + 1))
        rs = sorted(ratio(fg, px) for px in box.get_flattened_data())
        r = rs[len(rs) // 10]  # 10. percentil: en enkelt lyskant må ikke vælte teksten, men et felt må
        need = 3 if t["size"] >= 24 or (t["size"] >= 18.66 and t["weight"] >= 700) else 4.5
        if r < worst[0]: worst = (r, t["t"])
        if r < need: bad += 1; print(f"  KONTRAST {s}: «{t['t']}» {r:.2f} < {need}")
        if t["size"] < 12: bad += 1; print(f"  STØRRELSE {s}: «{t['t']}» {t['size']} px")
    for a in data["taps"]:
        if min(a["w"], a["h"]) < 44: bad += 1; print(f"  TRYKFLADE {s}: «{a['t']}» {a['w']:.0f}×{a['h']:.0f}")
    print(f"{s}: {len(data['texts'])} tekstfelter, laveste kontrast {worst[0]:.2f} («{worst[1]}»), {len(data['taps'])} trykflader")
sys.exit(1 if bad else 0)
