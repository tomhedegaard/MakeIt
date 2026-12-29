-- 0080_balanced_health_program.sql
--
-- Preset 1, "Balanceret sundhed"
-- (docs/superpowers/specs/2026-12-29-balanced-health-design.md, afsnit 4).
--
-- BAL-08: two strength days, one interval day, one easy day. No fixed
-- kilos (weight null): the member picks a weight at the target RPE, so
-- the onboarding skips the 1RM questions for this goal. Sets on time and
-- distance need 0079.
--
-- Goes in as a DRAFT (is_published = false). Nobody can see or start it,
-- and the goal stays hidden in onboarding, until a physiologist or an
-- experienced trainer has approved exercises, doses and stand-ins
-- (src/lib/exercise/alternatives.ts). Publish it in the coach studio.

-- The new goal. Drop by definition, not by name: 0003 let Postgres name it.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.members'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%goal_focus%'
  loop
    execute format('alter table public.members drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.members
  add constraint members_goal_focus_check check (
    goal_focus is null or goal_focus in (
      'strength', 'hypertrophy', 'hybrid',
      'squat_spec', 'bench_spec', 'deadlift_spec', 'balanced'
    )
  );

do $$
declare
  v_program uuid;
  v_day     uuid;
  v_missing text;
begin
  if exists (select 1 from public.programs where code = 'BAL-08') then
    return;
  end if;

  -- A slug that is not in the library would give an exercise without clip,
  -- cues or alternatives. Say so here instead of in a member's session.
  select string_agg(s, ', ') into v_missing
  from unnest(array[
    'kettlebell-swing',
    'trap-bar-deadlift',
    'dumbbell-bench-press',
    'machine-seated-cable-row',
    'dumbbell-goblet-split-squat',
    'dumbbell-suitcase-carry',
    'rowing-machine-steady-state',
    'rowing-intervals',
    'box-jump',
    'back-squat',
    'dumbbell-seated-overhead-press',
    'lat-pulldown',
    'single-leg-dumbbell-romanian-deadlift',
    'single-leg-balance',
    'incline-treadmill-walk',
    '90-90-hip-switches',
    'quadruped-thoracic-rotation'
  ]) as s
  where not exists (select 1 from public.exercises e where e.slug = s);
  if v_missing is not null then
    raise warning 'BAL-08: missing in exercises: %', v_missing;
  end if;

  insert into public.programs (code, name, type, description, weeks, level, is_published, audience)
  values (
    'BAL-08',
    'Balanceret sundhed',
    'Balanced',
    'Fire pas om ugen: to med styrke, et med intervaller og en rolig tur. Styrke, kondition, balance og bevægelighed i samme uge. Du vælger selv vægten. Kræver et fuldt udstyret center.',
    8,
    'Alle niveauer',
    false,
    'adult'
  )
  returning id into v_program;

  insert into public.program_days (program_id, position, day_label, title, estimated_minutes)
  values (v_program, 1, 'Dag A', 'Styrke A', 45)
  returning id into v_day;
  insert into public.program_day_exercises (program_day_id, exercise_id, exercise_name, cue, position, sets)
  values
    (v_day, (select id from public.exercises where slug = 'kettlebell-swing'), 'Kettlebell Swing', 'Hurtigt og spændstigt fra hoften. Stop, mens farten stadig er høj.', 1,
     '[{"reps": 8, "weight": null, "rpe": 6, "rest_sec": 60}, {"reps": 8, "weight": null, "rpe": 6, "rest_sec": 60}, {"reps": 8, "weight": null, "rpe": 6, "rest_sec": 60}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'trap-bar-deadlift'), 'Trap Bar Deadlift', 'Flad ryg, pres gulvet væk. Vælg en vægt, hvor du kunne tage to gentagelser mere.', 2,
     '[{"reps": 5, "weight": null, "rpe": 8, "rest_sec": 150}, {"reps": 5, "weight": null, "rpe": 8, "rest_sec": 150}, {"reps": 5, "weight": null, "rpe": 8, "rest_sec": 150}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'dumbbell-bench-press'), 'Dumbbell Bench Press', 'Skulderbladene samlet, albuerne i 45 grader. Kontrol ned.', 3,
     '[{"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'machine-seated-cable-row'), 'Seated Cable Row', 'Rank ryg, træk håndtaget mod navlen, skuldrene ned.', 4,
     '[{"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'dumbbell-goblet-split-squat'), 'Split Squat', 'Lang skridtlængde, overkroppen oprejst. 8 pr. ben.', 5,
     '[{"reps": 8, "weight": null, "rpe": 8, "rest_sec": 75}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 75}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'dumbbell-suitcase-carry'), 'Suitcase Carry', 'Vægt i den ene hånd, kroppen lige. 30 meter pr. side.', 6,
     '[{"distance_m": 30, "weight": null, "rpe": 7, "rest_sec": 60}, {"distance_m": 30, "weight": null, "rpe": 7, "rest_sec": 60}]'::jsonb);

  insert into public.program_days (program_id, position, day_label, title, estimated_minutes)
  values (v_program, 2, 'Dag B', 'Intervaller', 40)
  returning id into v_day;
  insert into public.program_day_exercises (program_day_id, exercise_id, exercise_name, cue, position, sets)
  values
    (v_day, (select id from public.exercises where slug = 'rowing-machine-steady-state'), 'Opvarmning', 'Romaskine, cykel eller løb. Roligt, så du kan føre en samtale.', 1,
     '[{"seconds": 600, "weight": 0, "rpe": null, "rest_sec": 0}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'rowing-intervals'), '4 × 4 minutter', 'Hårdt, men jævnt: du kan kun sige få ord. Tre minutters rolig bevægelse mellem hver.', 2,
     '[{"seconds": 240, "weight": 0, "rpe": 8, "rest_sec": 180}, {"seconds": 240, "weight": 0, "rpe": 8, "rest_sec": 180}, {"seconds": 240, "weight": 0, "rpe": 8, "rest_sec": 180}, {"seconds": 240, "weight": 0, "rpe": 8, "rest_sec": 0}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'rowing-machine-steady-state'), 'Nedkøling', 'Sæt tempoet helt ned, til pulsen falder.', 3,
     '[{"seconds": 300, "weight": 0, "rpe": null, "rest_sec": 0}]'::jsonb);

  insert into public.program_days (program_id, position, day_label, title, estimated_minutes)
  values (v_program, 3, 'Dag C', 'Styrke B', 45)
  returning id into v_day;
  insert into public.program_day_exercises (program_day_id, exercise_id, exercise_name, cue, position, sets)
  values
    (v_day, (select id from public.exercises where slug = 'box-jump'), 'Box Jump', 'Spring op, land blødt, træd ned. Fuld fart hver gang.', 1,
     '[{"reps": 5, "weight": 0, "rpe": null, "rest_sec": 75}, {"reps": 5, "weight": 0, "rpe": null, "rest_sec": 75}, {"reps": 5, "weight": 0, "rpe": null, "rest_sec": 75}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'back-squat'), 'Back Squat', 'Bryst op, knæ ud. Vælg en vægt, hvor du kunne tage to gentagelser mere.', 2,
     '[{"reps": 5, "weight": null, "rpe": 8, "rest_sec": 150}, {"reps": 5, "weight": null, "rpe": 8, "rest_sec": 150}, {"reps": 5, "weight": null, "rpe": 8, "rest_sec": 150}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'dumbbell-seated-overhead-press'), 'Seated Overhead Press', 'Pres lige op, ribbenene nede, ingen svaj.', 3,
     '[{"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'lat-pulldown'), 'Lat Pulldown', 'Træk albuerne ned mod siderne, brystet op mod stangen.', 4,
     '[{"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}, {"reps": 8, "weight": null, "rpe": 8, "rest_sec": 90}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'single-leg-dumbbell-romanian-deadlift'), 'Single-Leg Romanian Deadlift', 'Vip fra hoften på ét ben, ryggen lang. 8 pr. ben.', 5,
     '[{"reps": 8, "weight": null, "rpe": 7, "rest_sec": 75}, {"reps": 8, "weight": null, "rpe": 7, "rest_sec": 75}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'single-leg-balance'), 'Single-Leg Balance', '30 sekunder pr. ben. Stå tæt på noget, du kan støtte dig til.', 6,
     '[{"seconds": 30, "weight": 0, "rpe": null, "rest_sec": 30}, {"seconds": 30, "weight": 0, "rpe": null, "rest_sec": 30}]'::jsonb);

  insert into public.program_days (program_id, position, day_label, title, estimated_minutes)
  values (v_program, 4, 'Dag D', 'Rolig tur', 50)
  returning id into v_day;
  insert into public.program_day_exercises (program_day_id, exercise_id, exercise_name, cue, position, sets)
  values
    (v_day, (select id from public.exercises where slug = 'incline-treadmill-walk'), 'Rask gang', '45 minutter i et tempo, hvor du kan føre en samtale. Gå gerne udenfor.', 1,
     '[{"seconds": 2700, "weight": 0, "rpe": null, "rest_sec": 0}]'::jsonb),
    (v_day, (select id from public.exercises where slug = '90-90-hip-switches'), '90/90 Hip Switches', 'Rolige skift fra side til side, uden at presse.', 2,
     '[{"seconds": 120, "weight": 0, "rpe": null, "rest_sec": 0}]'::jsonb),
    (v_day, (select id from public.exercises where slug = 'quadruped-thoracic-rotation'), 'Quadruped Thoracic Rotation', 'Et minut pr. side. Følg albuen med øjnene.', 3,
     '[{"seconds": 120, "weight": 0, "rpe": null, "rest_sec": 0}]'::jsonb);
end $$;
