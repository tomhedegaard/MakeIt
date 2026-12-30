---
name: HQ by MakeIt
description: Dansk coaching-app til styrketræning. Ét system i to tilstande, Glas (lys) og Grafit (mørk). Dybde gennem glas og lys, runde former, én skrift, og tallene er det, der lyser.
colors:
  glas-base: "#CDCED3"
  glas-card-solid: "#E6E6E9"
  glas-ink: "#111418"
  glas-dim: "#40464C"
  glas-signal: "#111418"
  glas-on-signal: "#FFFFFF"
  glas-heart: "#B3202F"
  glas-food: "#116A35"
  glas-body: "#A8380B"
  glas-mind: "#1D4ED8"
  glas-ok: "#0E5C2E"
  glas-warn: "#6B5200"
  glas-danger: "#9C1F15"
  grafit-base: "#000101"
  grafit-card-solid: "#0D0F11"
  grafit-ink: "#F4F1EA"
  grafit-dim: "#A4A8AD"
  grafit-signal: "#F4ECDD"
  grafit-on-signal: "#141312"
  grafit-heart: "#F2545B"
  grafit-food: "#45C487"
  grafit-body: "#FF9C41"
  grafit-mind: "#5B9DF5"
  grafit-ok: "#45C487"
  grafit-warn: "#FACC15"
  grafit-danger: "#F87171"
typography:
  hero-lg:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "5.5rem"
    fontWeight: 500
    lineHeight: 0.95
    letterSpacing: "-0.04em"
  hero:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "4.5rem"
    fontWeight: 500
    lineHeight: 0.95
    letterSpacing: "-0.04em"
  title:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "2.625rem"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "-0.035em"
  section:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.025em"
  card:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1.25
    letterSpacing: "-0.01em"
  copy:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0"
  meta:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: "0"
  micro:
    fontFamily: "Instrument Sans, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: "0"
rounded:
  tile: "22px"
  card: "30px"
  full: "9999px"
spacing:
  tile-gap: "8px"
  text-gap: "12px"
  card-gap: "12px"
  card-margin: "14px"
  page-margin: "20px"
  card-padding: "20px"
  section-gap: "32px"
  page-margin-md: "40px"
components:
  button-primary:
    backgroundColor: "{colors.glas-signal}"
    textColor: "{colors.glas-on-signal}"
    rounded: "{rounded.full}"
    padding: "0 20px"
    height: "50px"
    typography: "{typography.copy}"
  button-ghost:
    textColor: "{colors.glas-ink}"
    rounded: "{rounded.full}"
    padding: "0 16px"
    height: "50px"
  button-sm:
    rounded: "{rounded.full}"
    padding: "0 14px"
    height: "44px"
    typography: "{typography.meta}"
  card:
    backgroundColor: "{colors.glas-card-solid}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-padding}"
  tile:
    backgroundColor: "{colors.glas-card-solid}"
    rounded: "{rounded.tile}"
    padding: "12px"
    height: "88px"
  tab-bar:
    rounded: "{rounded.full}"
    height: "66px"
  segment:
    rounded: "{rounded.full}"
    height: "54px"
---

# Design System: HQ by MakeIt

**Status 02.12.2026: fundamentet er bygget, og de fem faner (I dag, Træn, Mad, Sind, Crew), HRV, buddy, menu-siderne (Mig, indstillinger, Reps, Forskning, Beskeder), passet, programsiden, øvelsesbiblioteket, betaling, Coach School, login og onboarding er flyttet.** Tom valgte denne retning den 30.11.2026 ud fra billeder af I dag og HRV. Farver, skrift, former og glas ligger i `src/app/globals.css` bag et scope: `glas` følger telefonen, `grafit` er altid mørk. Flyttede ruter og afsnit står i `src/lib/design/moved.ts`; skallen (`AppShell`) giver dem scopet og den svævende fanebjælke. Alt andet er stadig Nord, og der gælder `docs/design/NORD.md` og Nords gates. MakeIt Ung er ikke tegnet og bliver i Nord, også på I dag. Prøvesiden `/glas` viser byggeklodserne i begge tilstande (`/glas?mode=grafit` tvinger den mørke).

Kilde: billederne og tokens i `.reviews/2026-11-30-visuelt-loeft/` (`retninger.html`, `ud/*.png`, `check.py`). Frontmatter er normativ; prosaen forklarer brugen. Det, der ikke er tegnet endnu, står samlet under "Ikke afgjort" og må ikke gættes ind i koden.

## Overview

**Creative North Star: "Kun lyset skifter"**

Roligt, eksklusivt og præcist. Referencen er Soma (Rondesignlab): dybde gennem glas og lys, runde former, én figur, og medlemmets egne tal som det, der bærer skærmen. Det er ikke fitnesscenter: ingen neon, ingen råb, ingen pynt.

Systemet har to tilstande. **Glas** er dagen: kølig lysegrå flade og frostet glas. **Grafit** er natten og passet: næsten sort flade, røgfarvet glas og tal, der lyser. Skrift, former, afstande, figur og indhold er de samme i begge. Kun lyset skifter.

**Key Characteristics:**
- Flade, glas, lys: tre lag i den rækkefølge. Glas ligger aldrig på glas.
- Runde former: kort 30 px, fliser 22 px, alt trykbart er pilleformet.
- Én skrift (Instrument Sans), sentence case, titler slutter med punktum.
- Blæk er interaktion i Glas, varmt lys i Grafit. Domænefarver er prikker og data, aldrig tekst.
- Én figur i to slags lys, kun i de store øjeblikke.
- Ingen 0–100-scores: ms, kg, minutter, dage.

**Står fast fra før (uændret af skiftet):** funktion, struktur, navigation og flows; ærlige tal; den danske stemme; tilgængelighed (kontrast, 44 px, reduceret bevægelse); navnet "HQ by MAKEIT".

## Colors

En monokrom base i hver tilstand, ét signal og fire domænefarver i streng dosering.

### Flade og blæk

| Rolle | Glas | Grafit | Brug |
|---|---|---|---|
| Flade (`base`) | `#CDCED3` | `#000101` | Sidens baggrund. Også native chrome og statusbjælke |
| Blæk (`ink`) | `#111418` | `#F4F1EA` | Titler, tal, brødtekst, ikoner |
| Dæmpet (`dim`) | `#40464C` | `#A4A8AD` | Etiketter, metadata, inaktive faner, placeholder |
| Hårstreg (`hair`) | blæk 12 % | hvid 10 % | Skillelinjer inde i kort |

Der er én sekundær tekstfarve. Nords `faint` udgår; placeholder bruger `dim`.

### Glas

| Del | Glas | Grafit |
|---|---|---|
| Kortfyld | hvid 50 % | `#181A1D` 56 % |
| Kant | hvid 75 %, 1 px | hvid 10 %, 1 px |
| Slør | `blur(26px) saturate(1.35)` | `blur(24px) saturate(1.2)` |
| Skygge | `0 24px 44px -26px` blågrå 45 % + lys overkant indvendig | lys overkant indvendig (hvid 12 %) + `0 30px 50px -30px` sort |
| Chipfyld (på kort) | hvid 62 % | hvid 10 % |
| Fast erstatning (`card-solid`) | `#E6E6E9` | `#0D0F11` |

`card-solid` er kortet uden slør. Det bruges, når browseren ikke kan `backdrop-filter`, når brugeren har bedt om mindre gennemsigtighed (`prefers-reduced-transparency`) eller mere kontrast (`prefers-contrast: more`), og i lange lister (se The Glass Rule).

### Lys

Hver tilstand har ét fast lyslag over fladen og under indholdet (`--light`):
- **Glas:** blødt hvidt lys fra øverste venstre hjørne og en svag mørkning mod bunden (blågrå, højst 28 %). Fladens mørkeste punkt er `#B1B3BB`.
- **Grafit:** et svagt, køligt skær fra øverst til højre (13 %). Fladens lyseste punkt er `#191C1E`.

### Signal

- **Glas:** blæk (`#111418`) med hvid tekst. Hovedknap, fremdrift, valgt tilstand.
- **Grafit:** varmt lys (`#F4ECDD`) med mørk tekst (`#141312`) og en blød glød om hovedknappen.
- **Mos udgår af appen.** Nords accent (`#2E4A3B`) bruges ikke i Glas og Grafit. Webshoppen beholder sin, til dens etape kommer.

### Domæner

| Domæne | Glas | Grafit |
|---|---|---|
| Krop (`body`) | `#A8380B` | `#FF9C41` |
| Mad (`food`) | `#116A35` | `#45C487` |
| Hjerte (`heart`) | `#B3202F` | `#F2545B` |
| Sind (`mind`) | `#1D4ED8` | `#5B9DF5` |

Bånd i grafer er domænefarven i 20 % (Glas) eller 26 % (Grafit). `data-domain`-mønstret fra `docs/DOMAIN_COLOR_SYSTEM.md` fortsætter.

### Status

`ok`, `warn` og `danger` står i frontmatter. De bruges kun på kort og i alerts, altid med ikon og ord, aldrig som fri tekst direkte på fladen. Der er ingen info-farve; info er monokrom.

### Målt kontrast

Mindste kontrast mod de værste flader (fladens mørkeste eller lyseste punkt og kortet oven på den):

| Farve | Glas | Grafit | Krav |
|---|---|---|---|
| Blæk | 8,8 | 10,7 | 4,5 |
| Dæmpet | 4,6 | 5,1 | 4,5 |
| Status (på kort) | 5,3 | 4,4 over figurens lyskant, ellers 6,9 | 4,5 |
| Domænefarver (prik, bånd, markør) | 3,1 | 3,6 | 3,0 |
| Tekst på hovedknap | 18,5 | 15,8 | 4,5 |

Status i Grafit holder ikke 4,5 på et kort, der ligger over figurens lyskant. Derfor ligger alerts aldrig over figuren.

### Tilstande

- Slutmål: **Glas** ligger på `:root`. Indtil alle flader er flyttet, ligger systemet bag `ThemeScope` (`glas` eller `grafit`). **Grafit** aktiveres af telefonens indstilling (`prefers-color-scheme: dark`).
- **Passet er altid Grafit.** `/session/[id]` tvinges mørk via `ThemeScope`, uanset indstilling.
- **Coach-konsollen** er ikke flyttet og bliver i Nord nat, til den får sin egen etape.
- Der er ingen manuel omskifter i appen.

### Named Rules

**The Signature Rule.** Uændret. HQ er produktet, MakeIt er afsenderen: "HQ by MAKEIT", med "HQ" i husets skrift i vægt 600, "by" i dæmpet og ordmærket bagefter. I Grafit vendes ordmærket til lyst. Regler: `docs/BRAND_MARK.md`.

**The Dot Rule.** Domænefarve er aldrig tekst. Den må være: en prik på 7 px foran en etiket, bånd og markører i grafer og målere, og ikonbaggrunden i en statuspille. Kickeren selv står i dæmpet. Domænefarve er aldrig i knapper, titler, brødtekst eller kortbaggrunde. Dette afløser Nords farvede kickere.

**The Lit Numbers Rule.** I Grafit lyser medlemmets egne tal: `text-shadow: 0 0 26px` varmt lys 42 %. Gløden må kun sidde på datatal (hero-tal og nøgletal) og på hovedknappen. Aldrig på titler, etiketter, enheder eller brødtekst. Glas har ingen glød; der bærer blækket tallet.

## Typography

**Font:** Instrument Sans, fallback `system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif`. Vægt 400 til brød og etiketter, 500 til titler, tal og knapper. Vægt 600 findes kun to steder: "HQ" i navnet og stemmemærket `// HQ`. Der findes ingen anden skrift, og serif er fravalgt (Keramik-retningen).

**Character:** En rolig, let smal grotesk i sentence case. Store tal og titler står stramt (−0,035em til −0,04em); brød står uden spærring.

### Skalaen (eneste tilladte størrelser)

De otte roller fra Nord fortsætter. Tre størrelser er løftet.

| Token | px | Før | Rolle | Eksempler |
|---|---|---|---|---|
| `text-hero-lg` | 88 | 88 | Hero-tal fra tablet og op | Samme tal som `text-hero` |
| `text-hero` | 72 | 64 | Hero-tal, ét pr. skærm | "43" i måleren |
| `text-title` | 42 | 34 | Sidetitel | "I dag.", "HRV." |
| `text-section` | 24 | 22 | Kortets hovedtitel, sektionstitel, nøgletal | "Dag A · Squat", "16", "43 ms" i en flise |
| `text-card` | 17 | 17 | Korttitel i lister, øvelsesnavn | "Back squat" |
| `text-copy` | 15 | 15 | Brødtekst, knaptekst | "Start pas" |
| `text-meta` | 13 | 13 | Etiketter, kicker, metadata, enhed ved tal | "Dagens session · STR-12 · uge 4", "ms" |
| `text-micro` | 12 | 12 | Fanelabels, tidsstempler, akselabels | "I dag", "Træn" |

Billederne brugte enkelte mellemstørrelser (27, 23 og 13,5 px). De lander på skalaen, når skærmene bygges. Fanelabels er nu `text-micro` (12 px); Nords undtagelse på 11 px udgår. Ingen tekst er under 12 px.

### Tal
- Danske talformater: "1.420", "137,5 kg", "6,5". Intervaller med en-dash og kun i tal: "51–57 ms".
- Enheden står efter tallet i `text-meta` og dæmpet ("43 ms", "65 min"), aldrig i tallets størrelse.
- `.numeric` og `.tabular` fortsætter som i Nord.

### Named Rules
**The One Voice Rule.** Én skrift, sentence case. Ingen `uppercase`, ingen `font-mono`, ingen spærret tracking.

**The Eight Sizes Rule.** Hvis en størrelse ikke står i tabellen, findes den ikke. Vælg rollen, ikke pixelværdien.

**The Kicker Rule.** Kicker er `text-meta` i dæmpet, med en domæneprik foran, når blokken hører til et domæne. Højst én pr. blok, og den gentager aldrig titlen.

## Layout

- **Margin:** fri tekst står 20 px fra kanten, kort står 14 px fra kanten. Kort har 20 px indvendig margin. Fra `md` er sidemargin 40 px.
- **Rytme:** 8 px mellem fliser, 12 px mellem kort og mellem tekstblokke, 32 px mellem sektioner.
- **Retning:** venstrestillet. Kun måleren, dens aflæsning og tal i kolonner centreres.
- **Mobil shell:** en svævende fanebjælke i glas (I dag · Træn · Mad · Sind · Crew), 66 px høj, 14 px fra siderne og 22 px plus safe area fra bunden. Indholdet scroller under den.
- **Topbjælke:** "HQ by MAKEIT" til venstre, beskeder og profil til højre som 44 px runde trykflader. Ingen linje under.
- **Safe area:** `.safe-top` og `--safe-bottom` fortsætter som i Nord.
- **Touch:** 44 px er gulvet for alt trykbart, også hver fane i et segmenteret valg.

## Elevation & Depth

Dybde er tre lag: flade, lys og glas. Figuren ligger i fladen, lyset ligger over den, og glasset ligger øverst med indholdet.

### Named Rules

**The Glass Rule.**
- Glas ligger kun direkte på fladen eller figuren. Inde i et glaskort bruges chipfyld og hårstreger, aldrig et nyt slør.
- Højst seks slørede flader er synlige på én gang (I dag har fem: sessionskort, tre fliser, fanebjælke).
- Rækker i lange lister er aldrig slørede hver for sig. Listen ligger i ét kort eller bruger `card-solid`.
- Slør, skygge og glød kommer kun fra systemets klasser og tokens. Rå `backdrop-blur-*`, `shadow-*` og gradient-utilities i skærmkode er stadig forbudt.

**The Solid Fallback Rule.** Hvert glaskort skal kunne læses som `card-solid`: uden `backdrop-filter`, ved `prefers-reduced-transparency: reduce` og ved `prefers-contrast: more` (her bliver kanten også blæk 32 %).

**The Worst Case Rule.** Tekst på glas måles mod det værste, der kan ligge under: fladens mørkeste punkt i Glas, figurens lyskant i Grafit. `check.py` i reviewmappen gør det på det færdige skærmbillede.

Fokus er en 2 px outline i blæk med 2 px offset, i begge tilstande.

## Shapes

- **Kort:** 30 px. **Fliser og felter:** 22 px. **Alt trykbart** (knapper, chips, faner, fanebjælke, statuspiller): pilleformet. **Cirkler:** måleren, dens skive, prikker, avatar.
- Radius 0 udgår. Skarpe hjørner findes ikke i Glas og Grafit.
- Ikoner er fortsat `lucide-react` med `{...ICON}`, 22 px i fanebjælken, `currentColor`. Stregen er 1,75 px med runde ender og hjørner (Nord: 1,5 px, firkantede). Den aktive fane har 2,1 px.
- Ingen emoji som UI.

## Components

### Knapper
- **Primær:** signal-fyld, pilleformet, 50 px høj, `text-copy` i 500, pil til højre når den fører videre ("Start pas →"). Højst én pr. skærm. I Grafit har den glød.
- **Tertiær (ghost):** blæktekst uden fyld og kant, samme højde. Bruges ved siden af primær ("Behold original").
- **Lille:** 44 px, `text-meta`.
- **Sekundær, stor (64 px) og destruktiv** er ikke tegnet endnu.

### Kort og fliser
- **Kort:** glas, 30 px radius, 20 px indvendig margin. Indre rækker deles af hårstreger. HQ's linje øverst i kortet: `// HQ` som chip (vægt 600) og én sætning i `text-meta`.
- **Nøgletal i kort:** tre kolonner delt af hårstreger. Etiket i `text-micro` dæmpet over tallet i `text-section`.
- **Flise:** glas, 22 px radius, 88 px høj. Prik og etiket, tal med enhed, én linje status ("Under bånd").

### Segmenteret valg (faner på en side)
Glasbeholder på 54 px, pilleformet, med 4 px indvendig margin. Hver fane er 44 px høj. Aktiv fane: hvid med blød skygge (Glas) eller hvid 14 % (Grafit), tekst i 500.

### Fanebjælke
Glas, pilleformet, fem lige store felter. Ikon over label. Aktiv fane: blæk, tykkere streg og en chipflade på 58 × 50 px bag sig. Ingen domænefarve i bjælken.

### Måleren (HRV)
- En bue på 270° med åbning nedad. Skalaen er i ms og viser altid enheden, den måler i: 40–62 ms i billedet, én streg pr. ms og en længere for hver femte.
- **Båndet** (normalområdet) er en 7 px bue i Hjerte. **Snittet** er en kort tværstreg. **I morges** er en prik med en svag ring.
- I midten en glasskive med etiket ("HRV i morges"), tallet i `text-hero` og enheden.
- Under måleren står altid aflæsningen i ord: en statuspille med ikon og tekst ("Lav · under dit bånd") og linjen "Dit normalområde 51–57 ms · dit snit 54 ms". Måleren er pynt for skærmlæsere; ordene bærer indholdet.
- Måleren viser aldrig en score.

### Grafer
Linjen er blæk (1,75 px, runde samlinger). Båndet er en flad domænetint med 4 px radius. Seneste punkt er en prik i domænefarven. Hver graf har et tekst- eller tabelalternativ. Akser og gitter er ikke tegnet endnu.

### Figuren
- **Én figur, to slags lys.** Kilden er ét mørkt billede på sort. Den er bagt til to filer med rigtig gennemsigtighed (`public/figur/figur-glas.webp` og `figur-grafit.webp`, lavet af `.reviews/2026-11-30-visuelt-loeft/figur.py`), og tokenet `--fig-img` vælger filen efter tilstanden. Resultatet er det samme som at lægge billedet på fladen med `mix-blend-mode: screen` (i Glas med `brightness(2.5) contrast(.92)`), men uden blanding på tværs af lag, som er usikker i iOS-appen. I koden er det klassen `.figure` på et tomt, skjult element.
- **Kun i de store øjeblikke:** onboarding, I dag, HRV og start på pas. Ikke i landingens hero (20.12.2026). Aldrig som fast baggrund på hver skærm.
- **En kvindelig figur i landingens hero** (02.12.2026, Toms ønske). Hun er lavet på samme måde som den første: ét mørkt billede på sort (`img/figur-kvinde-grafit.png`), bagt af samme script til `figur-kvinde-glas.webp` og `figur-kvinde-grafit.webp`, med tokenet `--fig-kvinde-img`. Kilden er mørkere i kroppen, så scriptet løfter dens lys (gamma 0,75). Hendes stang tegnes om af scriptet med hans stangs tværsnit og en tykkelse, så de to stænger er lige tykke i hero, hvor hun står i 88 % af hans højde (05.12.2026, Toms ønske). Hun bruges kun i hero; appen har stadig den første figur alene. **Udgået 20.12.2026:** hero har ingen figurer længere, så hun bruges ikke noget sted. Filerne og tokenet ligger der stadig.
- Figuren er pynt (`alt=""`). Fri tekst står aldrig oven på dens lyse dele; den ligger bag glas eller fri af teksten.
- **Figuren er taget ud af I dag og HRV (20.12.2026, Toms beslutning):** stillingen med stang og løftede skuldre ligner ikke en rigtig squat. På I dag står sessionskortet lige under titlen, og på HRV står måleren alene. Figuren vises nu kun på prøvesiden `/glas`.
- **De 20 kerneløft er i Grafit (29.12.2026).** Klippene laves af `tools/exercise-3d`: ansigtsløs grafitfigur, mørkt udstyr, ingen muskelmarkering, grund `#0D0F11`. Ét sæt til begge tilstande. 540 biblioteksøvelser er MoveKit-klip omfarvet til samme udtryk med `tools/exercise-3d/regrade.py` (30.12.2026, migration 0083). 17 beholder det gamle klip på lys grund, fordi omfarvningen ikke blev god nok. Muskelfiguren i Krop-farven fortsætter som datagrafik.

### Delte primitiver
`PageHeader`, `PageTitle`, `SectionHeader`, `Card`, `Progress`, `Avatar`, `Stat`, `Sheet`, `Modal`, `ConfirmSheet` og `ThemeScope` fortsætter med samme ansvar og nye tokens. Sheets, modaler, felter, skyder og stepper er ikke tegnet endnu.

### Bevægelse
- Ikke tegnet endnu. Reglerne fra Nord gælder: 200 ms ease-out på tilstandsskift, og alt nyt skal have en variant til `prefers-reduced-motion: reduce`.
- Sløret animeres aldrig (hverken radius eller gennemsigtighed af et sløret lag under scroll).
- Ingen konfetti.

## Landing

**Status 02.12.2026: landingen er flyttet på grenen `feat/landing-glas` og venter på Toms gennemsyn.** Fortællingen, teksterne og bevægelsen er uændrede (`docs/LANDING_BRIEF.md`, `docs/LANDING_MOTION.md`).

- **Altid lys.** Landingen er Glas med `data-lys` (`<ThemeScope theme="glas" lys>`) og følger ikke telefonens mørke tilstand. Mørket er en del af fortællingen: HRV-kapitlet, natten og adgangspanelet er lokale `data-theme="grafit"`-blokke, og nat til morgen (`data-dawn`) blander fra Grafit til Glas. En ny mørk blok skal stadig begrundes i indholdet og have en linje her. Brug aldrig `ThemeScope` midt på siden.
- **Telefonerne er appen.** `PhoneFrame` giver hver skærm sit eget scope (`glas` med `data-lys`, eller `grafit` for passet), så skærmen ligner appen, uanset siden omkring den. Glaskort i en tegnet skærm er `.pane`: glaskortets farve, kant og skygge uden slør.
- **Hero uden figurer (20.12.2026, Toms beslutning).** Appen er billedet: overskrift, tekst og knap, og lige under dem de fire døre med appens rigtige skærme. De to 3D-figurer er taget ud, fordi de var blege i lys tilstand, stod under to stænger i hver sin vinkel og svævede uden jord. Intet er pinnet i hero. De tre løftere under scroll (squat, push press og rumænsk dødløft) står under øvelsesvæggen i Træning. Siden 29.12.2026 er de samme grafitfigur som klippene i væggen, med skygge under fødderne.
- **Domænet er tone og prik.** Dørene i hero er kort (`.pane`) med domænet som svag tone og prik; kapitlernes overskrifter og tal er blæk (The Dot Rule). Træning er neutral. Mad beholder sin tonede flade. Sind er et blødt lys i Sind-farven bag skærmene (`.mind-field`), ikke en flad flade, og åndedrættet er en glaskugle i tynde ringe (`.breath-orb`, `.breath-ring`) (20.12.2026).
- **Søvngrafen** (`SleepScreen`) tegner nattens faser som afrundede bånd, hvor dybere søvn er tættere farve, og de syv nætter som slanke, runde søjler (20.12.2026). Det er retningen for appens øvrige grafer.
- **Glas:** kun menuen er sløret (`glass glass-bar`). Alt andet er faste kort, så siden kan scrolle let.
- **Former:** kort har kortets hjørner, felter og fliser flisens, og alt trykbart er pilleformet, som i appen.
- **Bevægelse:** reglerne i `docs/design/NORD.md` (Bevægelse) og byggeklodserne i `docs/LANDING_MOTION.md` gælder uændret. Landingens CSS er scopet til `[data-theme="glas"]`.

Ikke afgjort på landingen: kapitlernes toner er ført videre fra Nord og ikke tegnet om; "Spørg HQ"-panelet og FAQ'en har kun fået nye former. Reduceret bevægelse og en rigtig telefon er ikke prøvet efter flytningen.

## Do's and Don'ts

### Do:
- **Do** byg hver skærm i begge tilstande samtidig, og tag billede af begge.
- **Do** brug kun de otte størrelser, og vælg dem efter rolle.
- **Do** lad glas ligge direkte på fladen, og brug chipfyld og hårstreger inde i kortet.
- **Do** skriv aflæsningen i ord ved hver måler og graf.
- **Do** giv alt trykbart mindst 44 px.
- **Do** sørg for, at kortet kan læses som `card-solid`.
- **Do** afslut sidetitler med punktum og skriv tal på dansk.

### Don't:
- **Don't** læg glas på glas eller slør hver række i en liste.
- **Don't** brug domænefarve som tekst, knapfyld eller kortbaggrund.
- **Don't** lad andet end datatal og hovedknappen gløde, og lad intet gløde i Glas.
- **Don't** brug rå `shadow-*`, `backdrop-blur-*` eller gradient-utilities i skærmkode.
- **Don't** brug `uppercase`, `font-mono`, spærret tracking, serif eller en anden skrift.
- **Don't** vis 0–100-scores; vis ms, kg, minutter og dage.
- **Don't** brug figuren uden for de store øjeblikke, og læg ikke fri tekst på dens lyse dele.
- **Don't** læg alerts over figuren.
- **Don't** brug en-dash eller tankestreg i prosa; en-dash er kun til talintervaller.
- **Don't** brug emoji som UI.

## Ikke afgjort

Det her er ikke tegnet eller prøvet. Det skal afgøres med billeder, før det bygges:

- **Ydelse i de native skaller.** Slør og `mix-blend-mode` er ikke målt i Capacitor på iOS og Android. Grænsen på seks slørede flader er et forsigtigt gæt. Prøvesiden `/glas` har fem slørede flader og figuren og kan bruges til målingen.
- **Mørk tilstand i Android-skallen.** Om appens WebView følger telefonens lys/mørk-indstilling, er ikke prøvet.
- **Afledte værdier i koden, som ikke er tegnet:** `--bg-3` (chipfyld oven på `card-solid`), `--line-strong` og `--line-bright` (blæk 20 % og 32 %), muskelfigurens neutraler, og Sinds fokus-serie i Glas (`#0B647D`, mørknet fra Nords `#0E7490`, som kun holdt 2,6:1 mod fladens mørkeste punkt).
- **Ikonernes streg** (1,75 px, runde ender) er kun bygget i fanebjælken; alle andre ikoner har stadig Nords streg.
- **HRV afviger fra billedet to steder:** statuspillen bruger MakeIt-A'et som måler (som før, `docs/BRAND_MARK.md`) i stedet for en pil i en farvet cirkel, og kortet "14 nætter" bruger den eksisterende graf med akser, punkter og signaturforklaring, hvor billedet viste en enkel linje. "Sådan læste HQ natten" er et almindeligt kort. **Forløb, Indsigt og Lær** er ikke tegnet; de har fået det segmenterede valg og de nye farver og former, men deres indhold er Nords opbygning.
- **Træn er ikke tegnet.** Siden er flyttet ud fra systemets regler: det aktive program er det ene glaskort, resten er faste kort, og felter inde i kort har chipfyld. MakeIt Ung ser samme side i Nord, så den bruger kun klasser, der er ens i Nord (`.glass`, `.surface-2`, `.card-bleed`, `--inset`). Øvelsesklippene har deres egen lyse scene.
- **Mad er ikke tegnet.** Forsiden, indkøbslisten og indstillingerne er flyttet ud fra systemets regler: dagens indtag og vejning er det ene glaskort, resten er faste kort. Sheets har fået runde øverste hjørner, modaler kortets hjørner, og valgfelter flisens. Opsætningsguiden (`/nutrition/setup`) er flyttet, men ikke set, fordi demokontoen allerede har en profil.
- **Mind er ikke tegnet.** Hele afsnittet er flyttet ud fra systemets regler. Der er ingen glaskort; kortene er faste, undermenuen er en række piller, der kan scrolles (syv punkter kan ikke være i et segmenteret valg), og kontakter er pilleformede. MakeIt Ung med Mind-samtykke ser samme sider i Nord, så de bruger kun klasser, der er ens i Nord (`--soft-card`, `--domain-text`, `.alert-danger`). Mind-checkets skyder og selve åndedrætsøvelsen er ikke set i gang.
- **Crew og buddy er ikke tegnet.** De er flyttet ud fra systemets regler: månedens udfordring er Crews ene glaskort, resten er faste kort. Buddy-siden er kun set i lys, og "Hvorfor denne buddy?" er ikke set.
- **Menu-siderne er ikke tegnet.** Mig, indstillinger, Reps, Forskning og Beskeder er flyttet ud fra systemets regler. Reps' saldo er sidens ene glaskort; de fire andre sider har ingen glaskort. Kort inde i kort (form-checks på Mig, beskedbobler, felter i sheets) er fliser med chipfyld. Forsknings filtre er piller på 44 px, og domænet er en prik foran navnet i stedet for farvet tekst, kant og stribe. Reps' fortællebånd er et almindeligt kort, og komponenten `NarrativeBand` er fjernet, til båndet er tegnet. Mig og indstillinger kan MakeIt Ung åbne, så de bruger kun klasser, der er ens i Nord. Linjen "Tema" på Mig siger nu "Følger telefonen" (Ung: "Lys (Nord)"). Betaling (`/billing`), form-check og Coach School er ikke flyttet. Beskedernes levende tråd og skrivefelt er ikke set, fordi demotilstanden ikke har dem.
- **Passet er ikke tegnet.** Det er flyttet til Grafit ud fra systemets regler og er altid mørkt, også når telefonen står på lys. Top og bund er glasbjælker i fuld bredde (`.glass-bar`: ingen hjørner, én hårstreg mod indholdet), og sættets mål (kg, reps, RPE) er det ene glaskort med tal, der lyser. Resten er faste kort. Forhåndsvisningen af et planlagt pas har de samme bjælker og ingen glaskort. Figuren er ikke med. MakeIt Ung ser passet i Nords Nat som før; bjælkerne er en fast flade der, og resten står bag et flag i `SessionClient`. Øvelsesklippene har stadig deres lyse scene inde i det mørke kort. Afslutningsarket ("Session færdig"), form-check-optagelsen og et pas med tilpasning eller pause er ikke set. Knappers hover gælder nu kun enheder med mus, fordi `:hover` blev hængende efter et tryk på touch.
- **Programsiden og øvelsesbiblioteket er ikke tegnet.** De er flyttet ud fra systemets regler og har ingen glaskort. MakeIt Ung kan åbne dem, så de bruger kun klasser, der er ens i Nord. Filtre og visningsvalg er piller, muskel-mærkater er runde, og den primære muskels navn står i blæk med Krop-farven som prik og tone (`--domain-text`). Krop-stregen i venstre kant af "Typiske fejl" findes kun i Nord (`.domain-stroke`). Øvelsesklippet har kortets hjørner, og knappen oven på det har kortets flade bag sig (`.btn-on-media`), fordi klippets scene er lys i begge tilstande. En øvelse uden klip (tegnet figur med for/bag og køn) er ikke set.
- **Betaling og Coach School er ikke tegnet.** De er flyttet ud fra systemets regler og har ingen glaskort. MakeIt Ung kan ikke åbne dem. Betalings rækker (pris, næste fakturering) deles af hårstreger i kortet i stedet for et gitter med egen flade, og status er en chip. Coach Schools lektioner er fliser, beslutninger og bedømmelser er runde mærkater, og signalerne i en alert står i en flise med chipfyld. Betaling er kun set uden abonnement (demotilstanden har ingen Stripe), og appens rene statusvisning er ikke set. En lektions resultat, en lektion med video og en tilbageholdt beslutning er ikke set.
- **Login og onboarding er ikke tegnet.** De ligger uden for appens skal og sætter selv scopet `glas` (`ThemeScope`), så de følger telefonens lys/mørk som resten af appen. Login har ingen kort ud over kvitteringen "Mail sendt"; de tre loginmåder er det segmenterede valg i én glaspille, fejl bruger `.alert-danger`, og Google og Apple er sekundære knapper med kant (før uden kant). Onboarding har glasbjælker i top og bund som passet og ingen glaskort; valgene er faste kort, og løftenes svarmuligheder er piller. Figuren må stå i onboarding (se Figuren), men er ikke sat ind, fordi skærmen ikke er tegnet. Login med de tre faner er kun set ved at tvinge formularen frem i demotilstand; mail-link, Google og Apple er ikke prøvet mod den rigtige tjeneste. Siden "Nyt password" og onboardingens ventebillede er ikke set.
- **Målerens skala** regnes ud af tallene (måling, snit og bånd, med luft i begge ender og mindst 20 ms). Ved meget brede skalaer tyndes stregerne ud. Det er kun set med eksempeldata (43 ms, bånd 51–57).
- **I dag afviger fra billedet tre steder,** fordi den rigtige side har mere indhold end billedet: fliserne står to i bredden med sparkline og forklaringslinje (billedet viste tre smalle), øvelseslisten ligger nederst i sessionskortet, og "Start pas" har pilen fra teksten, ikke et ikon. Båndet "Et menneske skriver under" er et almindeligt kort, til fortællebåndet er tegnet.
- **Topbjælken har ingen kant,** så indholdet skæres skarpt af under den, når man scroller. En blød overgang er ikke tegnet.
- **I dag på desktop** bruger de nye farver og former, men er ikke tegnet: figuren vises ikke, og sidebjælken er Nords opbygning.
- **Figuren er ét AI-skabt stillbillede i én stilling.** Der findes ingen serie, ingen bevægelse og ingen egen 3D-model. Om grebet virker på øvelsesklippene, er uprøvet.
- **Skærme, der ikke er tegnet:** alt andet end I dag og HRV, herunder passet, Mad, Mind, Crew, menu-siderne, onboarding og login.
- **Dele, der ikke er tegnet:** felter, sheets, modaler, skyder, stepper, sekundær og destruktiv knap, tomme tilstande, fejl og alerts.
- **Desktop.** Sidebaren og den nummererede menu er ikke tegnet i det nye system.
- **Bevægelse.**
- **Mails, coach-konsollen, landingen og webshoppen** følger i egne etaper.

## Gates

Reglerne håndhæves i vitest. Gates omskrives sammen med fundamentet; de omgås ikke. Indtil en gate er omskrevet, holder den Nord for de flader, der ikke er flyttet.

| Gate i dag | Hvad der sker |
|---|---|
| `glas-theme.test.ts` (ny, 01.12.2026) | Holder Glas og Grafit: AA for blæk og dæmpet mod de værste flader, 3:1 for domænefarver som grafik, status på kort, de to Grafit-blokke er ens, samme tokens i begge tilstande, én formblok, slør kun fra `.glass`, fast erstatning ved manglende slør, mindre gennemsigtighed og mere kontrast, glød kun som token, prik-kicker |
| `nord-theme.test.ts` | Holder Nord for uflyttede flader. Justeret 01.12.2026: hjørner og skrift er scope-tokens, som skal være 0 og Schibsted Grotesk i Nord. Udgår, når Glas ligger på `:root` |
| `nord-surface-gate.test.ts` | Omskrives: slør, skygge og glød kun via systemets klasser; stadig ingen rå farveliterals, ingen clamp i overskrifter, ingen uppercase, mono eller tracking; native chrome følger tilstanden; hver side bruger `PageHeader` eller `PageTitle` |
| `nord-type-scale-gate.test.ts` | Fortsætter med de nye værdier |
| `nord-graphics-gate.test.ts` | Fortsætter; figurbilledet kommer på listen over tilladt grafik |
| `nord-shell-gate.test.ts`, `safe-area.test.ts`, `nord-busy-gate.test.ts` | Fortsætter |
| `contrast.test.ts`, `theme-tokens.test.ts` | Fortsætter; læser begge tilstande |
| `src/components/ui/touch-targets.test.ts` | Fortsætter; segmenteret valg og fanebjælke kommer med |
| `ThemeScope.test.tsx`, `theme-scope.test.ts` | Justeret 01.12.2026: passet er Grafit med mørk chrome (`#000101`), MakeIt Ung beholder Nat, og Ungs pas er uændret i Nord. Omskrives helt, når Glas ligger på `:root` |
| `glas-theme.test.ts`, sløringsbudget (ny, 01.12.2026) | Hver fil, der tegner `.glass`, står i `BLUR_BUDGET` med sit højeste antal under sin skærm, og ingen skærm må komme over seks |
| `moved.test.ts` (ny, 01.12.2026) | Kun ruterne i `moved.ts` er Glas; skallen sætter scopet; Ung bliver i Nord, og siderne, Ung kan åbne, har ingen faste hjørner; fanebjælken svæver på flyttede ruter, og sidste linje kan scrolles fri af den; HRV's undermenu er det segmenterede valg med faner på 44 px; browserens chrome følger fladen |
| `band.test.ts`, `HrvBandHero.test.ts` (01.12.2026) | Måleren rummer måling, snit og bånd; aflæsningen står i ord under den; ingen score |
