-- Local proof for 0073_hrv_coach_share_helper.sql.
--
-- Builds the HRV tables and the coach opt-in policies the way 0032 /
-- 0068 / 0059 leave them, shows that a coach cannot read a member who
-- opted in, applies the migration, and checks the closed behaviour.
-- Not part of CI (no Postgres service there).
--
-- Scratch database only. Refuses any other name.
--
--   sudo -u postgres psql -c "drop database if exists makeit_hrv_rls_check;"
--   sudo -u postgres psql -c "create database makeit_hrv_rls_check;"
--   sudo -u postgres psql -d makeit_hrv_rls_check -v ON_ERROR_STOP=1 \
--     -f scripts/verify-hrv-coach-share-rls.sql
--
\set ON_ERROR_STOP on

do $$
begin
  if current_database() <> 'makeit_hrv_rls_check' then
    raise exception
      'Refusing to run on %. Create a scratch database named makeit_hrv_rls_check.',
      current_database();
  end if;
end $$;

select 'create role anon nologin'
where not exists (select 1 from pg_roles where rolname = 'anon')
\gexec
select 'create role authenticated nologin'
where not exists (select 1 from pg_roles where rolname = 'authenticated')
\gexec
select 'create role service_role nologin bypassrls'
where not exists (select 1 from pg_roles where rolname = 'service_role')
\gexec

alter role anon nobypassrls;
alter role authenticated nobypassrls;
alter role service_role bypassrls;

drop schema if exists auth cascade;
drop schema if exists public cascade;
create schema auth;
create schema public;
grant usage on schema auth, public to anon, authenticated, service_role;

set timezone to 'UTC';

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;

create table public.members (
  id uuid primary key,
  is_coach boolean not null default false,
  invite_consumed_at timestamptz
);

create function public.is_current_user_coach()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select is_coach from public.members where id = auth.uid()),
    false
  );
$$;

create function public.is_current_user_invite_admitted()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.members
    where id = auth.uid()
      and invite_consumed_at is not null
  );
$$;

grant execute on function public.is_current_user_coach() to authenticated, service_role;
grant execute on function public.is_current_user_invite_admitted() to authenticated, service_role;

create table public.hrv_settings (
  member_id uuid primary key references public.members(id) on delete cascade,
  share_to_coach boolean not null default false,
  cycle_tracking_enabled boolean not null default false
);

create table public.hrv_readings (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  measured_at timestamptz not null
);

create table public.hrv_lifestyle_logs (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade
);

create table public.hrv_weekly_insights (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade
);

create table public.hrv_session_modifiers (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade
);

create table public.hrv_alerts (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  status text not null default 'open'
);

create table public.hrv_streak_events (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade
);

alter table public.members enable row level security;
alter table public.hrv_settings enable row level security;
alter table public.hrv_readings enable row level security;
alter table public.hrv_lifestyle_logs enable row level security;
alter table public.hrv_weekly_insights enable row level security;
alter table public.hrv_session_modifiers enable row level security;
alter table public.hrv_alerts enable row level security;
alter table public.hrv_streak_events enable row level security;

create policy "members readable to authed"
  on public.members for select
  to authenticated using (true);

create policy "members_own_settings" on public.hrv_settings
  for all using (member_id = auth.uid());

create policy "members_own_readings" on public.hrv_readings
  for all using (member_id = auth.uid());

create policy "members_own_lifestyle_logs" on public.hrv_lifestyle_logs
  for all using (member_id = auth.uid());

create policy "members_own_weekly_insights" on public.hrv_weekly_insights
  for select using (member_id = auth.uid());

create policy "members_own_session_modifiers" on public.hrv_session_modifiers
  for select using (member_id = auth.uid());

create policy "members_read_own_alerts" on public.hrv_alerts
  for select using (member_id = auth.uid());

create policy "members_own_streak_events" on public.hrv_streak_events
  for select using (member_id = auth.uid());

-- Policies as 0032 / 0068 left them: coach AND a subquery on hrv_settings.
create policy "coach_reads_opted_readings" on public.hrv_readings
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_readings.member_id
        and s.share_to_coach = true
    )
  );

create policy "coach_reads_opted_lifestyle_logs" on public.hrv_lifestyle_logs
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_lifestyle_logs.member_id
        and s.share_to_coach = true
    )
  );

create policy "coach_reads_opted_weekly_insights" on public.hrv_weekly_insights
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_weekly_insights.member_id
        and s.share_to_coach = true
    )
  );

create policy "coach_reads_opted_session_modifiers" on public.hrv_session_modifiers
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_session_modifiers.member_id
        and s.share_to_coach = true
    )
  );

create policy "coach_reads_opted_alerts" on public.hrv_alerts
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_alerts.member_id
        and s.share_to_coach = true
    )
  );

create policy "coach_updates_opted_alerts" on public.hrv_alerts
  for update using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_alerts.member_id
        and s.share_to_coach = true
    )
  );

create policy "coach_reads_streak_events" on public.hrv_streak_events
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_streak_events.member_id
        and s.share_to_coach = true
    )
  );

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'members',
    'hrv_settings',
    'hrv_readings',
    'hrv_lifestyle_logs',
    'hrv_weekly_insights',
    'hrv_session_modifiers',
    'hrv_alerts',
    'hrv_streak_events'
  ]
  loop
    execute format(
      'create policy invite_admitted_only on public.%I
         as restrictive
         for all
         to authenticated
         using (public.is_current_user_invite_admitted())
         with check (public.is_current_user_invite_admitted())',
      tbl
    );
  end loop;
end $$;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;

-- A opted out, B opted in, C has no settings row, D is an unadmitted
-- coach, E is the admitted coach, F is a second lifter.
insert into public.members (id, is_coach, invite_consumed_at) values
  ('11111111-1111-4111-8111-111111111111', false, now()),
  ('22222222-2222-4222-8222-222222222222', false, now()),
  ('33333333-3333-4333-8333-333333333333', false, now()),
  ('44444444-4444-4444-8444-444444444444', true, null),
  ('55555555-5555-4555-8555-555555555555', true, now()),
  ('66666666-6666-4666-8666-666666666666', false, now());

insert into public.hrv_settings (member_id, share_to_coach, cycle_tracking_enabled) values
  ('11111111-1111-4111-8111-111111111111', false, true),
  ('22222222-2222-4222-8222-222222222222', true, true);

insert into public.hrv_readings (id, member_id, measured_at) values
  ('a1000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', '2026-06-02 08:00+00'),
  ('a1000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', '2026-06-02 08:00+00'),
  ('a1000000-0000-4000-8000-000000000003', '33333333-3333-4333-8333-333333333333', '2026-06-02 08:00+00');

insert into public.hrv_lifestyle_logs (id, member_id) values
  ('a2000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('a2000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222'),
  ('a2000000-0000-4000-8000-000000000003', '33333333-3333-4333-8333-333333333333');

insert into public.hrv_weekly_insights (id, member_id) values
  ('a3000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('a3000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222'),
  ('a3000000-0000-4000-8000-000000000003', '33333333-3333-4333-8333-333333333333');

insert into public.hrv_session_modifiers (id, member_id) values
  ('a4000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('a4000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222'),
  ('a4000000-0000-4000-8000-000000000003', '33333333-3333-4333-8333-333333333333');

insert into public.hrv_alerts (id, member_id, status) values
  ('a5000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'open'),
  ('a5000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'open'),
  ('a5000000-0000-4000-8000-000000000003', '33333333-3333-4333-8333-333333333333', 'open');

insert into public.hrv_streak_events (id, member_id) values
  ('a6000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111'),
  ('a6000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222'),
  ('a6000000-0000-4000-8000-000000000003', '33333333-3333-4333-8333-333333333333');

-- ---------------------------------------------------------------- *
-- Before 0073: the coach subquery cannot see hrv_settings.
-- ---------------------------------------------------------------- *
begin;
select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
set local role authenticated;
do $$
declare
  settings_n integer;
  readings_n integer;
  alerts_n integer;
begin
  if not public.is_current_user_coach() then
    raise exception 'fixture coach is not recognised as coach';
  end if;

  select count(*) into settings_n from public.hrv_settings;
  if settings_n <> 0 then
    raise exception 'fixture coach can already read hrv_settings (%)', settings_n;
  end if;

  select count(*) into readings_n
  from public.hrv_readings
  where member_id = '22222222-2222-4222-8222-222222222222';
  if readings_n <> 0 then
    raise exception 'fixture did not reproduce the opted-in readings block (got %)', readings_n;
  end if;

  select count(*) into alerts_n
  from public.hrv_alerts
  where member_id = '22222222-2222-4222-8222-222222222222';
  if alerts_n <> 0 then
    raise exception 'fixture did not reproduce the opted-in alerts block (got %)', alerts_n;
  end if;
end $$;
rollback;

\ir ../supabase/migrations/0073_hrv_coach_share_helper.sql

-- ---------------------------------------------------------------- *
-- After 0073: catalog, grants, search_path.
-- ---------------------------------------------------------------- *
do $$
declare
  prosecdef boolean;
  proconfig text[];
  nviews integer;
begin
  select p.prosecdef, p.proconfig
    into prosecdef, proconfig
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'hrv_member_shares_with_coach';

  if prosecdef is distinct from true then
    raise exception 'helper is not security definer';
  end if;
  if proconfig is null or not (proconfig @> array['search_path=""'] or proconfig @> array['search_path=']) then
    raise exception 'helper search_path is not pinned (%)', proconfig;
  end if;

  if has_function_privilege('anon', 'public.hrv_member_shares_with_coach(uuid)', 'EXECUTE') then
    raise exception 'anon can execute the helper';
  end if;
  if has_function_privilege('public', 'public.hrv_member_shares_with_coach(uuid)', 'EXECUTE') then
    raise exception 'PUBLIC can execute the helper';
  end if;
  if not has_function_privilege('authenticated', 'public.hrv_member_shares_with_coach(uuid)', 'EXECUTE') then
    raise exception 'authenticated lost execute on the helper';
  end if;

  select count(*) into nviews
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'v';
  if nviews <> 0 then
    raise exception '0073 introduced a view';
  end if;

  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'hrv_settings'
      and policyname <> 'members_own_settings'
      and policyname <> 'invite_admitted_only'
  ) then
    raise exception 'hrv_settings gained a coach policy';
  end if;
end $$;

-- Coach: opted-in rows are visible; opted-out and missing-settings stay hidden.
-- Settings themselves stay unreadable, including cycle_tracking_enabled.
begin;
select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
set local role authenticated;
do $$
declare
  n integer;
  updated integer;
begin
  if public.hrv_member_shares_with_coach('22222222-2222-4222-8222-222222222222') is distinct from true then
    raise exception 'helper denied the opted-in member';
  end if;
  if public.hrv_member_shares_with_coach('11111111-1111-4111-8111-111111111111') is distinct from false then
    raise exception 'helper allowed an opted-out member';
  end if;
  if public.hrv_member_shares_with_coach('33333333-3333-4333-8333-333333333333') is distinct from false then
    raise exception 'helper allowed a member with no settings row';
  end if;

  select count(*) into n from public.hrv_settings;
  if n <> 0 then
    raise exception 'coach can read hrv_settings (%)', n;
  end if;

  select count(*) into n from public.hrv_readings
  where member_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then
    raise exception 'coach cannot read opted-in readings (%)', n;
  end if;
  select count(*) into n from public.hrv_lifestyle_logs
  where member_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then
    raise exception 'coach cannot read opted-in lifestyle logs (%)', n;
  end if;
  select count(*) into n from public.hrv_weekly_insights
  where member_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then
    raise exception 'coach cannot read opted-in weekly insights (%)', n;
  end if;
  select count(*) into n from public.hrv_session_modifiers
  where member_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then
    raise exception 'coach cannot read opted-in session modifiers (%)', n;
  end if;
  select count(*) into n from public.hrv_alerts
  where member_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then
    raise exception 'coach cannot read opted-in alerts (%)', n;
  end if;
  select count(*) into n from public.hrv_streak_events
  where member_id = '22222222-2222-4222-8222-222222222222';
  if n <> 1 then
    raise exception 'coach cannot read opted-in streak events (%)', n;
  end if;

  if exists (select 1 from public.hrv_readings where member_id <> '22222222-2222-4222-8222-222222222222')
     or exists (select 1 from public.hrv_lifestyle_logs where member_id <> '22222222-2222-4222-8222-222222222222')
     or exists (select 1 from public.hrv_weekly_insights where member_id <> '22222222-2222-4222-8222-222222222222')
     or exists (select 1 from public.hrv_session_modifiers where member_id <> '22222222-2222-4222-8222-222222222222')
     or exists (select 1 from public.hrv_alerts where member_id <> '22222222-2222-4222-8222-222222222222')
     or exists (select 1 from public.hrv_streak_events where member_id <> '22222222-2222-4222-8222-222222222222')
  then
    raise exception 'coach can read a member who has not shared HRV';
  end if;

  update public.hrv_alerts
     set status = 'reviewed_noted'
   where id = 'a5000000-0000-4000-8000-000000000002';
  get diagnostics updated = row_count;
  if updated <> 1 then
    raise exception 'coach cannot update an opted-in alert';
  end if;

  update public.hrv_alerts
     set status = 'reviewed_noted'
   where id = 'a5000000-0000-4000-8000-000000000001';
  get diagnostics updated = row_count;
  if updated <> 0 then
    raise exception 'coach updated an opted-out alert';
  end if;
end $$;
rollback;

-- Member A: own rows only. Helper returns false even for an opted-in peer.
begin;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;
do $$
declare
  n integer;
begin
  if public.hrv_member_shares_with_coach('22222222-2222-4222-8222-222222222222') is distinct from false then
    raise exception 'member enumerated another member consent via the helper';
  end if;
  if public.hrv_member_shares_with_coach('11111111-1111-4111-8111-111111111111') is distinct from false then
    raise exception 'non-coach helper call returned true for self';
  end if;

  select count(*) into n from public.hrv_readings
  where member_id <> '11111111-1111-4111-8111-111111111111';
  if n <> 0 then
    raise exception 'member A can read another member readings';
  end if;
  select count(*) into n from public.hrv_settings
  where member_id <> '11111111-1111-4111-8111-111111111111';
  if n <> 0 then
    raise exception 'member A can read another member settings';
  end if;
  select count(*) into n from public.hrv_alerts
  where member_id <> '11111111-1111-4111-8111-111111111111';
  if n <> 0 then
    raise exception 'member A can read another member alerts';
  end if;
end $$;
rollback;

-- Unadmitted coach JWT sees nothing, including via the helper.
begin;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
set local role authenticated;
do $$
begin
  if public.hrv_member_shares_with_coach('22222222-2222-4222-8222-222222222222') is distinct from false then
    raise exception 'unadmitted coach helper returned true';
  end if;
  if (select count(*) from public.hrv_readings) <> 0 then
    raise exception 'unadmitted coach read hrv_readings';
  end if;
end $$;
rollback;

-- service_role still sees every row. It is not a member JWT.
begin;
set local role service_role;
do $$
begin
  if (select count(*) from public.hrv_readings) <> 3 then
    raise exception 'service_role lost a readings row';
  end if;
  if (select count(*) from public.hrv_settings) <> 2 then
    raise exception 'service_role lost a settings row';
  end if;
end $$;
rollback;

-- anon cannot execute the helper.
begin;
set local role anon;
do $$
begin
  begin
    perform public.hrv_member_shares_with_coach('22222222-2222-4222-8222-222222222222');
    raise exception 'anon executed the helper';
  exception
    when insufficient_privilege then null;
  end;
end $$;
rollback;

\echo 'VERIFIED hrv coach share RLS'
