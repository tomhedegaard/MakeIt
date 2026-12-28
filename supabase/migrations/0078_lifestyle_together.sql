-- Report change 8: a weekly "did you do something with other people?" answer,
-- stored as one more lifestyle event type. Only widens the allowed values.
alter table public.hrv_lifestyle_logs
  drop constraint if exists hrv_lifestyle_logs_event_type_check;
alter table public.hrv_lifestyle_logs
  add constraint hrv_lifestyle_logs_event_type_check check (event_type in
    ('alcohol_drinks', 'sleep_hours', 'feeling', 'late_meal', 'sick', 'menstrual_start', 'together'));
