# Balanceret sundhed, sæt på tid og "Skift øvelse"

Godkendt af Tom 2026-12-29. Grundlag: `reports/Helhedssundhed og træningsfokus i HQ.md` (preset 1, fase 1 og 2).

## 1. Ugeskiftet (`src/lib/data/week-progression.ts`)
- En uge er færdig, når ingen pas i det aktive program er `scheduled` eller `active`. Oversprungne pas og andre programmers pas blokerer ikke.
- Næste uge beholder `exercise_id`, så klip og vejledning følger med.
- "Vælg selv" (`target_weight` null) forbliver null, indtil der er logget en vægt. Et sæt, der ikke er logget, holder vægten i stedet for at stige.
- Har en coach allerede lagt næste uge, rykkes kun `current_week`.

## 2. Sæt på tid og distance
- `session_sets`: `target_seconds`, `target_distance_m`, `logged_seconds`, `logged_distance_m`. Programskabelonens jsonb: `seconds`, `distance_m`.
- `weight: null` = vælg selv, `weight: 0` = ingen belastning. Et sæt på tid eller distance uden belastning viser intet vægtfelt.
- Nedtælling i passet. Felterne kan redigeres i coachens programbygger og pas-editor. Puls er ikke med; intensitet styres på RPE.

## 3. Skift øvelse
- Ét tryk i passet, 4–6 alternativer med klip og filter på udstyr. "Kun i dag" (standard) eller "Brug fremover".
- "Kun i dag" gemmer originalen i `session_exercises.planned` (jsonb), og ugeskiftet bygger på originalen med uændret vægt.
- "Brug fremover" ændrer også kommende planlagte pas i samme program.
- Kun før første loggede sæt i øvelsen. Vægten nulstilles til "vælg selv"; sidst løftede vægt vises.
- Alternativer: fast liste pr. slug (`src/lib/exercise/alternatives.ts`), ellers samme bevægelsesmønster og overlappende primære muskler. Hurtige øvelser uden fast liste får ingen forslag. MakeIt Ung er ikke med.

## 4. Programmet BAL-08
- Fire pas, otte uger, fuldt udstyret center. Kladde (`is_published = false`), til en fysiolog eller erfaren træner har godkendt øvelser, doser og alternativer.
- Målet "Balanceret sundhed" vises først i onboarding, når programmet er udgivet, og springer 1RM-trinnet over.

## Ikke med
Puls, sliders, hjemmeversion, fremgangsregel for vægte under 50 kg (2,5 % rundes væk).
