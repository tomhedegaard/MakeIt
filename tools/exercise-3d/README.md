# Øvelsesklip i 3D

Laver øvelsesloops i Glas og Grafit fra én scene: samme figur, samme kamera, kun lyset skifter. Plan og fund: `docs/superpowers/specs/2026-12-28-exercise-3d-pilot-design.md`.

## Opsætning (én gang)

Kræver `uv`, `ffmpeg` og en Mac med Apple-chip. Alt lander i `.venv/` og `.cache/`, som ikke er i git.

```bash
cd tools/exercise-3d
uv venv --python 3.13 .venv
uv pip install --python .venv/bin/python bpy==5.2.6 pillow scipy
mkdir -p .cache/mesh
curl -fL -o .cache/mesh/hbm.zip https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip
unzip .cache/mesh/hbm.zip -d .cache/mesh
```

Kroppen er bygget af "Human Base Meshes" fra Blender Studio (sha256 `811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515`). Licensen, CC0, står i filens egne metadata.

## Kommandoer

```bash
.venv/bin/python render.py back-squat --check               # kun teknikkrav
.venv/bin/python render.py back-squat --still               # start og yderpunkt som billeder
.venv/bin/python render.py back-squat bench                 # færdige klip i begge formater
.venv/bin/python render.py back-squat --light glas          # samme scene i Glas
.venv/bin/python figure.py                                  # byg figuren igen efter ændringer
```

Første rendering på en maskine bruger et par minutter ekstra på at kompilere grafikkode. Scriptet skriver aldrig i `public/`.

## Filer

- `figure.py`: krop, led og vægte. Mandlig og kvindelig krop blandet, ansigtet erstattet af en glat skal.
- `pose.py`: kædeled, arme og ben (IK), fod på tå og greb.
- `lifters.py`: landingens tre løftere som WebP uden baggrund (`public/landing/hero/`).
- `exercises.py`: stillinger, teknikkrav og udstyr for de 20 løft.
- `studio.py`: materiale, udstyr, lys og kamera.
- `regrade.py`: omfarver de købte MoveKit-klip til samme grafit. `subject.swift` finder figuren i hvert billede (kun macOS).
- `render.py`: læser `phases[]` i `supabase/seed-exercises-phases.sql` og laver webm, mp4 og poster.

## Ny øvelse

1. Skriv en funktion i `exercises.py`, der giver stillingen for `u` fra 0 (start) til 1 (yderpunkt).
2. Skriv dens krav ud fra `cues` og `mistakes` i `supabase/seed-exercises.sql`. Holder de ikke, renderes der ikke.
3. Tilføj den i `LIFTS`. `path` siger, hvor `u` er ved slutningen af hver fase. `kit` er udstyret, og `view` er en anden kameravinkel til liggende løft.
4. Mangler udstyret, så tegn det i `studio.py`.

Dødløft, OHP, pull-up og push press har ingen fase for vejen tilbage i seed-filen. De bruger `knots` (tid i ms, `u`), hvor vægten sænkes hen over skiftet mellem to gentagelser.

## Omfarvning af MoveKit-klip

```bash
swiftc -O subject.swift -o .cache/subject
.venv/bin/python regrade.py --out ../../MoveKit/.staging/grafit --all --jobs 6   # alle 557, cirka 3 timer, kan genoptages
.venv/bin/python regrade.py --out ../../MoveKit/.staging/proeve dead-bug         # enkelte klip
```

`NO_VOTE` i `regrade.py` er de klip, hvor udjævningen gav lyse pletter på gulvet. Listen er lavet ved gennemsyn. 17 klip bliver ikke gode med denne metode, fordi vandlinje, væg eller tynde snore ikke kan skilles fra baggrunden. De beholder den gamle udgave.
