-- 0081_balanced_health_per_side.sql
--
-- BAL-08: say what one set is on the two exercises done one side at a time.
-- 0080 had "2 sets of 30 m / 30 s" with a note "per side", which could be
-- read as one side per set or both. Meant: both sides in every set.
--
-- Single-Leg Balance runs on the countdown, so the set is now 60 seconds
-- with a change of leg halfway (as Quadruped Thoracic Rotation already is).
-- Suitcase Carry has no countdown: the distance stays 30 m per side, so a
-- swap to a two-handed carry keeps the same walk per hand.
--
-- Only touches rows that still read as 0080 wrote them; an edit made in the
-- coach studio wins.

update public.program_day_exercises e
set cue = 'Kroppen lige. Hvert sæt er begge sider: 30 meter med vægten i den ene hånd, så 30 meter med den i den anden.'
from public.program_days d
join public.programs p on p.id = d.program_id
where e.program_day_id = d.id
  and p.code = 'BAL-08'
  and e.exercise_name = 'Suitcase Carry'
  and e.cue = 'Vægt i den ene hånd, kroppen lige. 30 meter pr. side.';

update public.program_day_exercises e
set cue = 'Hvert sæt er begge ben: skift ben efter 30 sekunder. Stå tæt på noget, du kan støtte dig til.',
    sets = '[{"seconds": 60, "weight": 0, "rpe": null, "rest_sec": 30}, {"seconds": 60, "weight": 0, "rpe": null, "rest_sec": 30}]'::jsonb
from public.program_days d
join public.programs p on p.id = d.program_id
where e.program_day_id = d.id
  and p.code = 'BAL-08'
  and e.exercise_name = 'Single-Leg Balance'
  and e.cue = '30 sekunder pr. ben. Stå tæt på noget, du kan støtte dig til.'
  and e.sets = '[{"seconds": 30, "weight": 0, "rpe": null, "rest_sec": 30}, {"seconds": 30, "weight": 0, "rpe": null, "rest_sec": 30}]'::jsonb;
