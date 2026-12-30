-- 0082_balanced_health_warmup.sql
--
-- BAL-08: the two strength days opened straight with swings and jumps.
-- Put five easy minutes first, with a note to build up through light sets.
-- The dose is an estimate and is up for review with the rest of the draft.
--
-- Same exercise as the interval day's warm-up, so it has fixed stand-ins.
-- Skips a day that already has a warm-up (added in the coach studio, or
-- this file run twice). Sessions already handed out are not touched.

do $$
declare
  r record;
begin
  for r in
    select d.id, w.cue
    from public.program_days d
    join public.programs p on p.id = d.program_id
    join (values
      ('Styrke A', 'Roligt på romaskine, cykel eller gang, til du er varm. Tag så et par lette sæt swings, og gå gradvist op i vægt før Trap Bar Deadlift.'),
      ('Styrke B', 'Roligt på romaskine, cykel eller gang, til du er varm. Tag så et par lave hop, og gå gradvist op i vægt før Back Squat.')
    ) as w(title, cue) on w.title = d.title
    where p.code = 'BAL-08'
      and not exists (
        select 1 from public.program_day_exercises e
        where e.program_day_id = d.id and e.exercise_name = 'Opvarmning'
      )
  loop
    update public.program_day_exercises set position = position + 1 where program_day_id = r.id;

    insert into public.program_day_exercises (program_day_id, exercise_id, exercise_name, cue, position, sets)
    values (
      r.id,
      (select id from public.exercises where slug = 'rowing-machine-steady-state'),
      'Opvarmning', r.cue, 1,
      '[{"seconds": 300, "weight": 0, "rpe": null, "rest_sec": 0}]'::jsonb
    );

    update public.program_days set estimated_minutes = estimated_minutes + 5 where id = r.id;
  end loop;
end $$;
