# Øvelsesklip i Grafit: design- og arkitekturplan for piloten

> Status: godkendt af Tom og piloten renderet 28.12.2026. Klip og kontaktark ligger i `.reviews/2026-12-28-exercise-3d/`. Intet i `public/` er ændret; udrulning til de 20 løft afventer Toms valg.

## Mål

Tre øvelser i ny stil, lavet af et script, der kan køres igen og udvides til de 20 kerneøvelser. `public/exercise-demos/` røres ikke i piloten.

## Fund i repoet, der ændrer opgaven

| Opgaven sagde | Repoet siger | Følge |
|---|---|---|
| `bench-press` | Slug er `bench` | Filerne hedder `bench.*`, så appen finder dem |
| `phases[]` i `seed-exercises.sql` | De ligger i `supabase/seed-exercises-phases.sql` | Scriptet læser tiderne derfra |
| `lat-pulldown` eller `romanian-deadlift` | `lat-pulldown` er ikke en kerneøvelse, og `rdl` bruger stang | Tredje øvelse bliver `tricep-pushdown`, den eneste kerneøvelse i kabel |
| Loop på 3–4 sek. | `useVideoPhaseSync` regner med, at klippets længde går op i fasernes sum | Klippets længde er altid et helt antal gentagelser |

Appens fasemarkering kan ikke følge de nuværende klip: squat-klippet varer 7,73 sek., men faserne 3,0 sek.

| Øvelse | Faser (ms) | Billeder ved 30 fps | Loop |
|---|---|---|---|
| `back-squat` | 1500 / 400 / 1100 | 45 / 12 / 33 | 3,0 sek., 1 gentagelse |
| `bench` | 1400 / 300 / 1000 | 42 / 9 / 30 | 2,7 sek., 1 gentagelse |
| `tricep-pushdown` | 700 / 400 / 900 | 21 / 12 / 27 | 4,0 sek., 2 gentagelser |

Bænkpres bliver 2,7 sek. i stedet for 3. Fasetiderne går forud, ellers skrider markeringen.

## Værktøj

**Blender 5.2 LTS som Python-pakke (`bpy`), renderer Cycles.** Three.js er allerede i projektet, men Cycles beregner blødt lys, skygge og børstet metal fysisk korrekt, og Blender har skelet, vægtning og IK (hænder og fødder låses til stang og gulv) indbygget. Ingen ny afhængighed i appen; pakken ligger i et lokalt miljø uden for git.

## Figur og rig

- **Krop:** ét net fra Blender Studios "Human Base Meshes" (CC0 ifølge Blenders downloadliste; licensteksten kontrolleres, før klip tages i brug). Proportionerne gøres androgyne, ansigtet glattes helt ud, og overfladen forenkles til store, rolige former.
- **Skelet:** eget, enkelt skelet. Leddene får en fin, mørkere samling, så knæ, hofte, skulder og albue kan aflæses.
- **Bevægelse:** hver øvelse er en lille fil med nøglestillinger ved fasegrænserne. Stangens bane er givet; hænder og fødder følger med IK, så grebet ikke glider.
- Første og sidste stilling er ens, og hastigheden er nul i toppen, så loopet er uden hop.

## Materiale, lys og kamera

- **Figur:** mat grafit, lysere end udstyret, så kroppen er motivet. **Udstyr:** mørkt børstet metal.
- **Lys:** stort blødt hovedlys, svagt fyld og et køligt kantlys øverst fra højre, som i Grafits lyslag. Ingen glød.
- **Baggrund:** præcis `#0D0F11` i billedets kanter, svagt lysere bag figuren og blød kontaktskygge på gulvet.
- **Accent:** ingen i pilotens video. De nuværende klip viser musklerne med rødt; i det nye står de som mærkater under klippet. Jeg laver ét stillbillede med svag Krop-tone til sammenligning.
- **Kamera:** samme vinkel for alle øvelser, let 3/4 fra siden med lang brændvidde. Vinklen låses efter prøvebilleder af squat og bænk, fordi skiverne ikke må skjule stang og skuldre.
- **Portrait** renderes for sig med samme vinkel og egen beskæring. Figuren skal kunne læses i 104 px bredde, som i passet, hvor pauseknappen dækker nederste højre hjørne.

## Glas eller Grafit

**Ét klip i Grafit til begge tilstande.** To sæt giver dobbelt så mange filer, og passet er altid mørkt. Scenen får dog lyset som parameter, og piloten viser ét Glas-stillbillede pr. øvelse, så valget kan ses.

## Teknikkrav pr. øvelse

| Øvelse | Skal kunne måles eller ses |
|---|---|
| `back-squat` | Hofte under knæ i bunden, stang over midtfod, knæ i tæernes retning, hæl i gulvet, ingen overstrækning i top |
| `bench` | Stang rører midt på brystet, albuer ca. 45°, hoved, skulderblade og sæde på bænken, fødder i gulvet |
| `tricep-pushdown` | Albuen flytter sig ikke, start ved 90°, fuldt stræk i bunden, oprejst krop, stramt kabel |

Målene regnes ud fra skelettet, og renderingen stopper, hvis et krav brydes. Det erstatter ikke en træners øje.

## Filer

```
tools/exercise-3d/
  README.md      opsætning og kommandoer
  figure.py      krop, skelet, materiale
  studio.py      lys, kamera, udstyr
  exercises.py   nøglestillinger og teknikkrav pr. øvelse
  render.py      faser fra seed → billeder → webm, mp4, poster
```

Udgangsmappe: `.reviews/2026-12-28-exercise-3d/`. Pr. øvelse seks filer: `{slug}` og `{slug}-portrait` som WebM (VP9), MP4 (H.264, `yuv420p`, `+faststart`) og `-poster.jpg` fra bevægelsens yderpunkt. Landscape 1280×708 (kortets format 720:398), portrait 720×1280, 30 fps, ingen lyd, under 400 KB. Kildefilen til kroppen (50,6 MB) lægges ikke i git.

## Rækkefølge

1. Hent værktøj og kropsmodel, og mål rendertiden på ét billede.
2. Stillbilleder af figuren i start- og bundstilling. Ser kroppen ikke rigtig ud, rettes den, før der animeres.
3. Animér, kontrollér teknikkravene, og render de tre øvelser.
4. Kontaktark (start, yderpunkt, slut) og sammenligning med MoveKit i Glas- og Grafit-kort.
5. Rapport med målte filstørrelser, rendertider og behov for de 20.

## Skal afgøres før udskiftning, ikke i piloten

- Biblioteket har 577 klip. Skiftes kun de 20, står mørke og lyse klip side om side.
- Landingen bruger de samme filer (`ExerciseTile`, `LandingMunk`, `ChapterTrain`) og er altid lys. Udskiftning ændrer den også.
