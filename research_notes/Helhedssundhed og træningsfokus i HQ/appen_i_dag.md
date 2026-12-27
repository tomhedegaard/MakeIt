# Appen i dag: kortlægning af HQ by MakeIt (commit 0753bb0, 2026-12-27)

Statisk læsning af kode og migrationer. Live-database og kørende app er ikke tjekket. Stier er relative til repoets rod; `(app)` = `src/app/(app)`.

## A. Sundhedssyn

**Domæner**
- Fire farvedomæner: heart, food, body, mind (`src/app/globals.css:53-56`, `docs/DOMAIN_COLOR_SYSTEM.md`).
- Mobilfaner: I dag, Træn, Mad, Sind, Crew (`src/components/app/MobileTabBar.tsx:30-36`). HRV, Reps, Science og Mig ligger i menuen.
- Søvn, vand og restitution som egne søjler findes ikke.

**I dag** (`(app)/dashboard/page.tsx`), rækkefølge på telefon:
1. Dato, stribe og Reps-saldo
2. Dagens pas (størst, med primærknap)
3. Morgensignal: Hjerte, Mad (kcal af mål + protein), Sind; Kropsvægt kun ved tilvalg (`src/lib/dashboard/morning-signal.ts:200-207`)
4. Prosa og indsigtskort
5. Kommende pas
6. Crew
7. Besvarede form-checks

**Onboarding** (`src/app/onboarding/OnboardingClient.tsx:27-32`)
- Mål: Styrke, Hypertrofi, Powerbuilding, Dødløft-fokus.
- Niveau: Begynder/Mellem/Avanceret. Frekvens: 3/4/5 dage. Udstyr: Fuldt center / Hjemme + rack / Minimum. Derefter 1RM for fire løft og skader.
- Vægt, kropsmål, målvægt og kalorier spørges ikke her.
- Separat mad-opsætning (`(app)/nutrition/setup/SetupWizardClient.tsx`): Fedttab, Ombygning, Hold, Masse. Kropsvægt er påkrævet (linje 112-137).

**Kvantificering af krop og mad**
- Kcal og makroer tælles. Standardmål: cut 2200, recomp 2500, maintain 2400, mass 3000 (`src/lib/nutrition/plan-macros.ts:42-57`).
- Målet justeres ±100 kcal efter vægttrend; cut sigter mod −0,5 kg/uge (`src/lib/data/kcal-adjustment.ts`).
- Vægtlog: `weight_logs`. Vægtkortet på Mad vises som standard, medmindre tal skjules (`(app)/nutrition/page.tsx:168`).
- `member_body`: pejlemærke (retning, ikke målvægt), højde, fødselsår, køn, `show_weight_card` og `hide_numbers` (begge default false).
- Fotobedømmelse af måltid giver matchScore 0-100 (`src/lib/data/nutrition-photo-claude.ts`).
- Kropsbilleder, før/efter, fedtprocent, taljemål og point for vægttab findes ikke.

**Øvrig sundhed**

| Område | Status |
|---|---|
| Søvn | Manuelle timer i `hrv_lifestyle_logs`; kortet kræver forbundet kilde (`(app)/hrv/page.tsx:243`). Én body scan. Intet søvnmål |
| Vand | Ingen sporing. Kun tekst i MakeIt Ung og en pausebesked |
| Stress | Mind-check 1-5: energi, stress, fokus |
| Mindfulness | Syv hero-sessioner (åndedræt, fokus, restitution, debrief), personlige sessioner, journal |
| Social | Crew-feed, buddy, mentale cirkler. Ingen sporing af nærvær uden for appen |

**Sikkerhedsværn**
- Kaloriegulv: 1500 kvinder, 1800 mænd/ukendt, aldrig under hvilestofskifte (`src/lib/nutrition/calorie-floor.ts`).
- Pejlemærke aldrig under BMI 18,5; tempo højst 0,5 % af kropsvægt pr. uge (`src/lib/health/body-rules.ts`).
- Fire tidlige tegn: tre fuldt loggede dage i træk under gulvet, pejlemærke sænket 3 gange på 30 dage, 3 estimater rettet ned på 14 dage, 3 vejninger på én dag (`src/lib/health/food-signals.ts`). Coach får et indbakkepunkt; medlemmet får et blødt spørgsmål med henvisning til LMS og Livslinien (`src/components/mind/FoodSoftQuestion.tsx`).
- Forbudte ord: `src/lib/health/forbidden-words.ts`, testet i `copy-gate.test.ts`.
- Estimat-prompt: må aldrig vurdere måltid, krop eller vægt (`src/lib/data/nutrition-estimate-claude.ts:41-50`).
- Krisefilter dækker selvskade, selvmord, svær mistrivsel og stoffer, men ikke spiseforstyrrelser (`src/lib/mind/crisis-keywords.ts`).
- Eksplicit screening for spiseforstyrrelse ved start findes ikke. Overtræning hos voksne: kun motorens HRV/RPE-regler.

**MakeIt Ung (15-17), lukket pilot**
- Spærret: `/nutrition`, `/hrv`, Crew, buddy, coachbeskeder, form-check, Reps, betaling (`src/lib/youth/routes.ts`).
- Mad uden tal på `/ung/mad`. Sind kræver samtykke fra både forælder og ung.
- Program `UNG-01`: 3 dage, 8 uger, RPE 7, ingen kilo eller 1RM.
- Forælder varsles ved kriseudtryk, træning 12 af 14 dage eller gentagne dobbeltpas (`src/lib/youth/signals.ts`).

**Notifikationer og gamification**
- Push bl.a. "1 dag fra din X-dages streak … +50 Reps venter" for madlogning (`src/app/api/cron/streak-milestone-nudge/route.ts:105`) og mind-check-påmindelse.
- Reps (point): +250 pr. pas, +10 pr. madfoto, +50 ved 3/7/14/30 dages madstribe, mind-check op til +700.
- Niveauer: Lifter, Athlete, Beast, Legend. Rangliste kun i demo. Udfordring: 100.000 kg volumen.

## B. Træningsmotor

**Generering**
- Onboarding vælger et katalogprogram ud fra målet alene (`catalogProgramForProfile`, `src/lib/data/program-generator.ts:345`). 1RM skalerer vægtene, frekvens styrer datoer.
- Niveau, udstyr og skader gemmes, men indgår ikke i valg af program eller øvelser.
- `generateProgram` og en Claude-baseret generator findes i koden, men har ingen kaldere.
- Måltyper: strength, hypertrophy, hybrid, squat_spec, bench_spec, deadlift_spec. Udholdenhed findes ikke.

**Øvelsestags** (`src/lib/data/exercise-taxonomy.json`)
- `category`: lower-body, upper-body-push, upper-body-pull, shoulders, arms, core, full-body, power, mobility, cardio
- `pattern`: squat, hinge, lunge, push-horizontal, push-vertical, pull-horizontal, pull-vertical, core, isolation, carry, jump, olympic, mobility, conditioning
- `equipment`: barbell, dumbbell, kettlebell, cable, machine, band, bodyweight, trap-bar, sled, suspension, cardio-machine, accessory
- `difficulty`: beginner, intermediate, advanced
- Muskler: `primary_muscles`, `secondary_muscles`, `tertiary_muscles`
- Intet unilateral-felt på øvelser (kun `variant_reason='unilateral'` i `exercise_variant_map`).
- Af 577 øvelser: ca. 39 mobility, 35 cardio, 27 power.

**Kondition, mobilitet, plyometrik**
- Øvelserne findes i biblioteket, men der er ingen programtyper for løb, intervaller, zone 2, VO2max, mobilitet eller plyometrik.
- Sætformatet er reps, vægt, RPE og pause; felter for tid, distance og puls mangler.

**Præferencer**
- `members`: `goal_focus`, `experience_level`, `weekly_frequency` (2-6), `equipment_level`, fire 1RM-felter, `notes_injuries`.
- Vægtning eller fokus-sliders findes ikke. Nærmeste UI-mønster: "hvad nu hvis"-sliders (`src/components/adaptive/CounterfactualSliders.tsx`).

**Sæt, reps og progression**
- Sæt, reps, RPE og pause kommer fra programskabelonen.
- Næste uge: +2,5 % på logget vægt; hold ved RPE over 8,5 (unge 7,5); hver 4. uge deload på 70 %. Reps ændres ikke, og kropsvægtsøvelser progredierer ikke.
- Tilvalgt daglig tilpasning efter HRV, søvn, alkohol, følelse, RPE og form-check gør kun passet lettere, pauser det eller sender det til coach (`src/lib/adaptive/engine.ts`).

**Programmer i dag**

| Kode | Navn | Type | Uger |
|---|---|---|---|
| STR-12 | PR-Block | Strength | 12 |
| HYP-08 | Build Phase | Hypertrophy | 8 |
| PWR-10 | Powerbuilding | Hybrid | 10 |
| DL-06 | Deadlift Specialization | Specialization | 6 |
| UNG-01 | Grundstyrke | Strength (unge) | 8 |

Coaches kan bygge flere, men kun i de fire typer.
