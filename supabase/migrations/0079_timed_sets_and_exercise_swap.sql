-- 0079_timed_sets_and_exercise_swap.sql
--
-- 1) Sets on time or distance (spec 2026-12-29-balanced-health, afsnit 2).
--    A set used to hold only reps and weight, so an interval, a balance
--    hold or a carry could not be written down. target_weight keeps two
--    meanings: null = the member picks a weight, 0 = no load.
-- 2) "Skift øvelse · kun i dag" (afsnit 3): the lift the program had
--    planned, so next week is built from it and not from the stand-in.
--
-- Additive, apart from the data corrections in 3) and 4). The app reads these columns, so run it before deploy.

alter table public.session_sets
  add column if not exists target_seconds    integer check (target_seconds > 0),
  add column if not exists target_distance_m integer check (target_distance_m > 0),
  add column if not exists logged_seconds    integer check (logged_seconds >= 0),
  add column if not exists logged_distance_m integer check (logged_distance_m >= 0);

comment on column public.session_sets.target_seconds is
  'Set on time: planned work in seconds. Null for sets on reps or distance.';
comment on column public.session_sets.target_distance_m is
  'Set on distance: planned metres. Null for sets on reps or time.';

alter table public.session_exercises
  add column if not exists planned jsonb;

comment on column public.session_exercises.planned is
  'Set while a member has swapped the exercise for today only: { exercise_id, exercise_name, cue, weights: [{ position, weight }] }. Week progression restores it.';

comment on column public.program_day_exercises.sets is
  'jsonb array of { reps, weight, rpe, rest_sec, seconds?, distance_m? }. weight null = member picks, 0 = no load.';

-- 3) Four isolation lifts were filed under a pressing or pulling pattern,
--    which made a triceps pushdown a "stand-in" for the overhead press.
update public.exercises
set pattern = 'isolation'
where slug in ('barbell-curl', 'tricep-pushdown', 'lateral-raise', 'standing-calf-raise');

-- 4) MakeIt Ung: weight null now reads "vælg selv", so bodyweight lifts in
--    UNG-01 must say 0 (no load), or a plank would ask for kilos.
update public.program_day_exercises pde
set sets = (
  select jsonb_agg(s.value || '{"weight": 0}'::jsonb order by s.ordinality)
  from jsonb_array_elements(pde.sets) with ordinality as s(value, ordinality)
)
from public.program_days d, public.programs p, public.exercises e
where d.id = pde.program_day_id
  and p.id = d.program_id
  and p.code = 'UNG-01'
  and e.id = pde.exercise_id
  and e.equipment = 'bodyweight'
  and jsonb_array_length(pde.sets) > 0;
