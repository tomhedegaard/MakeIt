-- Local proof for 0072_security_invoker_views.sql.
--
-- Builds the three views the way 0001 / 0005 / 0041 create them, shows
-- that a member can read another member's balance and Stripe
-- subscription id, applies the migration, and checks the closed
-- behaviour. Not part of CI (no Postgres service there).
--
-- Scratch database only. Refuses any other name.
--
--   sudo -u postgres psql -c "drop database if exists makeit_view_rls_check;"
--   sudo -u postgres psql -c "create database makeit_view_rls_check;"
--   sudo -u postgres psql -d makeit_view_rls_check -v ON_ERROR_STOP=1 \
--     -f scripts/verify-security-invoker-views.sql
--
\set ON_ERROR_STOP on

do $$
begin
  if current_database() <> 'makeit_view_rls_check' then
    raise exception
      'Refusing to run on %. Create a scratch database named makeit_view_rls_check.',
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

-- Minimal tables. Policies are copied from the migrations that define
-- them (0001, 0004, 0005, 0032), not loosened for the test.
create table public.members (
  id uuid primary key,
  is_coach boolean not null default false
);

-- Same helper as 0004. SQL functions are checked at creation, so the
-- members table has to exist first.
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

grant execute on function public.is_current_user_coach() to anon, authenticated, service_role;

create table public.reps_transactions (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  delta integer not null
);

create table public.subscriptions (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  stripe_subscription_id text not null,
  product_kind text not null,
  status text not null,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false
);

create table public.sessions (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  status text not null,
  scheduled_for date,
  completed_at timestamptz
);

create table public.session_exercises (
  id uuid primary key,
  session_id uuid not null references public.sessions(id) on delete cascade
);

create table public.session_sets (
  id uuid primary key,
  session_exercise_id uuid not null references public.session_exercises(id) on delete cascade,
  position integer not null,
  target_rpe numeric(3,1),
  logged_rpe numeric(3,1),
  logged_reps integer
);

create table public.hrv_settings (
  member_id uuid primary key references public.members(id) on delete cascade,
  share_to_coach boolean not null default false
);

create table public.hrv_session_modifiers (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  session_id uuid references public.sessions(id),
  modifier_type text not null,
  confidence numeric(3,2),
  reason text not null,
  accepted_by_member boolean,
  reviewed_by text,
  created_at timestamptz not null default now()
);

create table public.hrv_readings (
  id uuid primary key,
  member_id uuid not null references public.members(id) on delete cascade,
  measured_at timestamptz not null,
  readiness_bucket text
);

alter table public.members enable row level security;
alter table public.reps_transactions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.sessions enable row level security;
alter table public.session_exercises enable row level security;
alter table public.session_sets enable row level security;
alter table public.hrv_settings enable row level security;
alter table public.hrv_session_modifiers enable row level security;
alter table public.hrv_readings enable row level security;

create policy "members readable to authed"
  on public.members for select
  to authenticated using (true);

create policy "reps read own" on public.reps_transactions for select to authenticated
  using (member_id = auth.uid());

create policy "coach read reps_transactions"
  on public.reps_transactions for select
  to authenticated
  using (public.is_current_user_coach());

create policy "subscriptions: own read"
  on public.subscriptions for select
  to authenticated
  using (member_id = auth.uid());

create policy "subscriptions: coach read"
  on public.subscriptions for select
  to authenticated
  using (public.is_current_user_coach());

create policy "own sessions"
  on public.sessions for all
  to authenticated using (member_id = auth.uid()) with check (member_id = auth.uid());

create policy "coach read sessions"
  on public.sessions for select
  to authenticated
  using (public.is_current_user_coach());

create policy "own session_exercises"
  on public.session_exercises for all
  to authenticated using (
    exists (select 1 from public.sessions s where s.id = session_id and s.member_id = auth.uid())
  );

create policy "coach read session_exercises"
  on public.session_exercises for select
  to authenticated
  using (public.is_current_user_coach());

create policy "own session_sets"
  on public.session_sets for all
  to authenticated using (
    exists (
      select 1 from public.session_exercises se
      join public.sessions s on s.id = se.session_id
      where se.id = session_exercise_id and s.member_id = auth.uid()
    )
  );

create policy "coach read session_sets"
  on public.session_sets for select
  to authenticated
  using (public.is_current_user_coach());

create policy "members_own_settings" on public.hrv_settings
  for all using (member_id = auth.uid());

create policy "members_own_session_modifiers" on public.hrv_session_modifiers
  for select using (member_id = auth.uid());

create policy "coach_reads_opted_session_modifiers" on public.hrv_session_modifiers
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_session_modifiers.member_id
        and s.share_to_coach = true
    )
  );

create policy "members_own_readings" on public.hrv_readings
  for all using (member_id = auth.uid());

create policy "coach_reads_opted_readings" on public.hrv_readings
  for select using (
    public.is_current_user_coach()
    and exists (
      select 1 from public.hrv_settings s
      where s.member_id = hrv_readings.member_id
        and s.share_to_coach = true
    )
  );

-- Views as shipped, before 0072. security definer is the default.
create or replace view public.member_reps_balance as
select m.id as member_id,
       coalesce(sum(t.delta), 0)::integer as balance
from public.members m
left join public.reps_transactions t on t.member_id = m.id
group by m.id;

create or replace view public.member_active_subscriptions as
select
  s.member_id,
  s.product_kind,
  s.status,
  s.current_period_end,
  s.cancel_at_period_end,
  s.stripe_subscription_id
from public.subscriptions s
where s.status in ('trialing','active','past_due');

create or replace view public.adaptive_outcomes_v0 as
  select
    hsm.id                 as modifier_id,
    hsm.member_id,
    hsm.session_id,
    hsm.modifier_type,
    hsm.confidence,
    hsm.accepted_by_member,
    hsm.reviewed_by,
    hsm.created_at         as adapted_at,
    s.status               as session_status,
    s.completed_at,
    (
      select avg(ss.logged_rpe - ss.target_rpe)::numeric(4,2)
      from public.session_sets ss
      join public.session_exercises se on ss.session_exercise_id = se.id
      where se.session_id = hsm.session_id
        and ss.logged_rpe is not null
        and ss.target_rpe is not null
        and ss.position = 1
    )                      as top_set_rpe_delta,
    (
      select case
        when count(*) = 0 then null
        else (count(ss.logged_reps)::numeric / count(*))::numeric(4,3)
      end
      from public.session_sets ss
      join public.session_exercises se on ss.session_exercise_id = se.id
      where se.session_id = hsm.session_id
    )                      as completion_ratio,
    (
      select hr.readiness_bucket
      from public.hrv_readings hr
      where hr.member_id = hsm.member_id
        and hr.measured_at::date = (s.scheduled_for::date + interval '1 day')::date
      order by hr.measured_at desc
      limit 1
    )                      as next_day_readiness
  from public.hrv_session_modifiers hsm
  join public.sessions s on s.id = hsm.session_id
  where hsm.reason = 'adaptive_v0';

-- Mirrors Supabase default privileges: API roles can select the views.
grant select on all tables in schema public to anon, authenticated, service_role;

-- A lifter, another lifter, an opted-in lifter, a lifter with no
-- ledger rows, and a coach.
insert into public.members (id, is_coach) values
  ('11111111-1111-4111-8111-111111111111', false),
  ('22222222-2222-4222-8222-222222222222', false),
  ('33333333-3333-4333-8333-333333333333', false),
  ('44444444-4444-4444-8444-444444444444', false),
  ('55555555-5555-4555-8555-555555555555', true);

insert into public.reps_transactions (id, member_id, delta) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111', 100),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', '11111111-1111-4111-8111-111111111111', 250),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', '22222222-2222-4222-8222-222222222222', 9999),
  ('cccccccc-cccc-4ccc-8ccc-ccccccccccc1', '33333333-3333-4333-8333-333333333333', 50),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', '55555555-5555-4555-8555-555555555555', 1);

insert into public.subscriptions (
  id, member_id, stripe_subscription_id, product_kind, status, cancel_at_period_end
) values
  ('a0a0a0a0-a0a0-40a0-80a0-a0a0a0a0a0a1', '11111111-1111-4111-8111-111111111111', 'sub_A', 'crew', 'active', false),
  ('a0a0a0a0-a0a0-40a0-80a0-a0a0a0a0a0a2', '11111111-1111-4111-8111-111111111111', 'sub_A_canceled', 'crew', 'canceled', true),
  ('b0b0b0b0-b0b0-40b0-80b0-b0b0b0b0b0b1', '22222222-2222-4222-8222-222222222222', 'sub_B', 'one_on_one', 'active', false);

insert into public.hrv_settings (member_id, share_to_coach) values
  ('11111111-1111-4111-8111-111111111111', false),
  ('22222222-2222-4222-8222-222222222222', false),
  ('33333333-3333-4333-8333-333333333333', true);

insert into public.sessions (id, member_id, status, scheduled_for, completed_at) values
  ('a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1', '11111111-1111-4111-8111-111111111111', 'completed', '2026-06-01', '2026-06-01 18:00+00'),
  ('b1b1b1b1-b1b1-41b1-81b1-b1b1b1b1b1b1', '22222222-2222-4222-8222-222222222222', 'completed', '2026-06-01', '2026-06-01 18:00+00'),
  ('c1c1c1c1-c1c1-41c1-81c1-c1c1c1c1c1c1', '33333333-3333-4333-8333-333333333333', 'completed', '2026-06-01', '2026-06-01 18:00+00');

insert into public.session_exercises (id, session_id) values
  ('a2a2a2a2-a2a2-42a2-82a2-a2a2a2a2a2a2', 'a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1'),
  ('b2b2b2b2-b2b2-42b2-82b2-b2b2b2b2b2b2', 'b1b1b1b1-b1b1-41b1-81b1-b1b1b1b1b1b1'),
  ('c2c2c2c2-c2c2-42c2-82c2-c2c2c2c2c2c2', 'c1c1c1c1-c1c1-41c1-81c1-c1c1c1c1c1c1');

insert into public.session_sets (id, session_exercise_id, position, target_rpe, logged_rpe, logged_reps) values
  ('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3', 'a2a2a2a2-a2a2-42a2-82a2-a2a2a2a2a2a2', 1, 6, 8, 5),
  ('b3b3b3b3-b3b3-43b3-83b3-b3b3b3b3b3b3', 'b2b2b2b2-b2b2-42b2-82b2-b2b2b2b2b2b2', 1, 5, 9, 3),
  ('c3c3c3c3-c3c3-43c3-83c3-c3c3c3c3c3c3', 'c2c2c2c2-c2c2-42c2-82c2-c2c2c2c2c2c2', 1, 6, 7, 4);

insert into public.hrv_readings (id, member_id, measured_at, readiness_bucket) values
  ('a4a4a4a4-a4a4-44a4-84a4-a4a4a4a4a4a4', '11111111-1111-4111-8111-111111111111', '2026-06-02 08:00+00', 'high'),
  ('b4b4b4b4-b4b4-44b4-84b4-b4b4b4b4b4b4', '22222222-2222-4222-8222-222222222222', '2026-06-02 08:00+00', 'very_low'),
  ('c4c4c4c4-c4c4-44c4-84c4-c4c4c4c4c4c4', '33333333-3333-4333-8333-333333333333', '2026-06-02 08:00+00', 'normal');

insert into public.hrv_session_modifiers (
  id, member_id, session_id, modifier_type, confidence, reason, accepted_by_member, reviewed_by
) values
  ('a5a5a5a5-a5a5-45a5-85a5-a5a5a5a5a5a5', '11111111-1111-4111-8111-111111111111', 'a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1', 'top_set_reduction', 0.80, 'adaptive_v0', true, 'auto'),
  ('a5a5a5a5-a5a5-45a5-85a5-a5a5a5a5a5a6', '11111111-1111-4111-8111-111111111111', 'a1a1a1a1-a1a1-41a1-81a1-a1a1a1a1a1a1', 'paused_session', 0.50, 'hrv_low_readiness_b_prong', true, 'auto'),
  ('b5b5b5b5-b5b5-45b5-85b5-b5b5b5b5b5b5', '22222222-2222-4222-8222-222222222222', 'b1b1b1b1-b1b1-41b1-81b1-b1b1b1b1b1b1', 'volume_reduction', 0.70, 'adaptive_v0', false, null),
  ('c5c5c5c5-c5c5-45c5-85c5-c5c5c5c5c5c5', '33333333-3333-4333-8333-333333333333', 'c1c1c1c1-c1c1-41c1-81c1-c1c1c1c1c1c1', 'session_shorten', 0.60, 'adaptive_v0', true, 'auto');

-- ---------------------------------------------------------------- *
-- Before 0072: the definer views leak.
-- ---------------------------------------------------------------- *
begin;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;
do $$
declare
  leaked_balance integer;
  leaked_stripe text;
  leaked_outcomes integer;
begin
  select balance into leaked_balance
  from public.member_reps_balance
  where member_id = '22222222-2222-4222-8222-222222222222';
  if leaked_balance is distinct from 9999 then
    raise exception 'fixture did not reproduce the reps leak (got %)', leaked_balance;
  end if;

  select stripe_subscription_id into leaked_stripe
  from public.member_active_subscriptions
  where member_id = '22222222-2222-4222-8222-222222222222';
  if leaked_stripe is distinct from 'sub_B' then
    raise exception 'fixture did not reproduce the subscription leak (got %)', leaked_stripe;
  end if;

  select count(*) into leaked_outcomes
  from public.adaptive_outcomes_v0
  where member_id = '22222222-2222-4222-8222-222222222222';
  if leaked_outcomes <> 1 then
    raise exception 'fixture did not reproduce the adaptive leak (got %)', leaked_outcomes;
  end if;
end $$;
rollback;

\ir ../supabase/migrations/0072_security_invoker_views.sql

-- ---------------------------------------------------------------- *
-- After 0072.
-- ---------------------------------------------------------------- *
do $$
declare
  r record;
begin
  for r in
    select c.relname, c.reloptions
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname in (
        'member_reps_balance',
        'member_active_subscriptions',
        'adaptive_outcomes_v0'
      )
  loop
    if not (
      r.reloptions @> array['security_invoker=true']
      or r.reloptions @> array['security_invoker=on']
    ) then
      raise exception '% is not security_invoker (options %)', r.relname, r.reloptions;
    end if;
  end loop;

  if has_table_privilege('anon', 'public.member_reps_balance', 'SELECT')
     or has_table_privilege('anon', 'public.member_active_subscriptions', 'SELECT')
     or has_table_privilege('anon', 'public.adaptive_outcomes_v0', 'SELECT') then
    raise exception 'anon can still select a member view';
  end if;

  if not has_table_privilege('authenticated', 'public.member_reps_balance', 'SELECT')
     or not has_table_privilege('authenticated', 'public.member_active_subscriptions', 'SELECT')
     or not has_table_privilege('authenticated', 'public.adaptive_outcomes_v0', 'SELECT') then
    raise exception 'authenticated lost select on a member view';
  end if;

  if not has_table_privilege('service_role', 'public.member_reps_balance', 'SELECT')
     or not has_table_privilege('service_role', 'public.member_active_subscriptions', 'SELECT')
     or not has_table_privilege('service_role', 'public.adaptive_outcomes_v0', 'SELECT') then
    raise exception 'service_role lost select on a member view';
  end if;
end $$;

-- Member A: own rows only, with the real numbers.
begin;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
set local role authenticated;
do $$
declare
  n integer;
  bal integer;
  stripe text;
  delta numeric;
  ratio numeric;
  readiness text;
  outcomes integer;
begin
  select count(*) into n from public.member_reps_balance;
  if n <> 1 then
    raise exception 'member A sees % reps rows', n;
  end if;
  select balance into bal from public.member_reps_balance;
  if bal is distinct from 350 then
    raise exception 'member A balance %', bal;
  end if;
  if exists (
    select 1 from public.member_reps_balance
    where member_id <> '11111111-1111-4111-8111-111111111111'
  ) then
    raise exception 'member A can read another member reps row';
  end if;

  select count(*) into n from public.member_active_subscriptions;
  if n <> 1 then
    raise exception 'member A sees % subscription rows', n;
  end if;
  select stripe_subscription_id into stripe from public.member_active_subscriptions;
  if stripe is distinct from 'sub_A' then
    raise exception 'member A stripe id %', stripe;
  end if;

  select count(*) into outcomes from public.adaptive_outcomes_v0;
  if outcomes <> 1 then
    raise exception 'member A sees % adaptive rows', outcomes;
  end if;
  select top_set_rpe_delta, completion_ratio, next_day_readiness
    into delta, ratio, readiness
  from public.adaptive_outcomes_v0;
  if delta is distinct from 2.00 or ratio is distinct from 1.000 or readiness is distinct from 'high' then
    raise exception 'member A outcome delta=% ratio=% readiness=%', delta, ratio, readiness;
  end if;
  if exists (
    select 1 from public.adaptive_outcomes_v0
    where member_id <> '11111111-1111-4111-8111-111111111111'
  ) then
    raise exception 'member A can read another member adaptive row';
  end if;

  -- Own modifier is still visible on the base table. The non-adaptive
  -- reason stays out of the view (filtered in the view, not by RLS).
  if (select count(*) from public.hrv_session_modifiers) <> 2 then
    raise exception 'member A lost a modifier on the base table';
  end if;
end $$;
rollback;

-- Member D has no ledger rows and must still see balance 0.
begin;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
set local role authenticated;
do $$
declare
  n integer;
  bal integer;
begin
  select count(*) into n from public.member_reps_balance;
  if n <> 1 then
    raise exception 'member D sees % reps rows', n;
  end if;
  select balance into bal from public.member_reps_balance
  where member_id = '44444444-4444-4444-8444-444444444444';
  if bal is distinct from 0 then
    raise exception 'member D balance %', bal;
  end if;
end $$;
rollback;

-- Coach: real balances and subscriptions, including a zero balance.
-- Adaptive rows must match what the coach can already read from the
-- base tables, and must not include the member who has not shared.
-- The opt-in policies subquery hrv_settings, which a coach cannot
-- read (members_own_settings). Both sides are therefore empty: the
-- view does not bypass that, and this migration does not widen it.
begin;
select set_config('request.jwt.claim.sub', '55555555-5555-4555-8555-555555555555', true);
set local role authenticated;
do $$
declare
  bal_a integer;
  bal_b integer;
  bal_d integer;
  subs text[];
  from_view uuid[];
  from_tables uuid[];
begin
  select balance into bal_a from public.member_reps_balance
  where member_id = '11111111-1111-4111-8111-111111111111';
  select balance into bal_b from public.member_reps_balance
  where member_id = '22222222-2222-4222-8222-222222222222';
  select balance into bal_d from public.member_reps_balance
  where member_id = '44444444-4444-4444-8444-444444444444';
  if bal_a is distinct from 350 or bal_b is distinct from 9999 or bal_d is distinct from 0 then
    raise exception 'coach balances A=% B=% D=%', bal_a, bal_b, bal_d;
  end if;

  select coalesce(array_agg(stripe_subscription_id order by stripe_subscription_id), '{}')
    into subs
  from public.member_active_subscriptions;
  if subs is distinct from array['sub_A', 'sub_B'] then
    raise exception 'coach subscriptions %', subs;
  end if;

  select coalesce(array_agg(distinct member_id order by member_id), '{}')
    into from_view
  from public.adaptive_outcomes_v0;

  select coalesce(array_agg(distinct hsm.member_id order by hsm.member_id), '{}')
    into from_tables
  from public.hrv_session_modifiers hsm
  join public.sessions s on s.id = hsm.session_id
  where hsm.reason = 'adaptive_v0';

  if from_view is distinct from from_tables then
    raise exception 'coach adaptive view % <> base tables %', from_view, from_tables;
  end if;
  if '22222222-2222-4222-8222-222222222222'::uuid = any(from_view) then
    raise exception 'coach adaptive view includes a member who has not shared HRV';
  end if;
  raise notice 'coach adaptive member ids: %', from_view;
end $$;
rollback;

-- service_role keeps the full ledger. It is not a member JWT.
begin;
set local role service_role;
do $$
declare
  n integer;
  bal integer;
begin
  select count(*) into n from public.member_reps_balance;
  if n <> 5 then
    raise exception 'service_role sees % reps rows', n;
  end if;
  select balance into bal from public.member_reps_balance
  where member_id = '22222222-2222-4222-8222-222222222222';
  if bal is distinct from 9999 then
    raise exception 'service_role balance for B is %', bal;
  end if;
  if (select count(*) from public.member_active_subscriptions) <> 2 then
    raise exception 'service_role lost a subscription row';
  end if;
  if (select count(*) from public.adaptive_outcomes_v0) <> 3 then
    raise exception 'service_role lost an adaptive row';
  end if;
end $$;
rollback;

-- anon has no grant left. A direct select must be permission denied.
begin;
set local role anon;
do $$
begin
  begin
    perform 1 from public.member_reps_balance;
    raise exception 'anon read member_reps_balance';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.member_active_subscriptions;
    raise exception 'anon read member_active_subscriptions';
  exception
    when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.adaptive_outcomes_v0;
    raise exception 'anon read adaptive_outcomes_v0';
  exception
    when insufficient_privilege then null;
  end;
end $$;
rollback;

\echo 'VERIFIED security_invoker views'
