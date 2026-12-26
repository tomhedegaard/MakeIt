-- Local proof for 0074_security_advisor_hardening.sql.
--
-- Recreates the flagged function signatures with the live grants,
-- applies the migration, and checks search_path plus EXECUTE.
-- Not part of CI (no Postgres service there).
--
-- Scratch database only. Refuses any other name.
--
--   sudo -u postgres psql -c "drop database if exists makeit_advisor_harden_check;"
--   sudo -u postgres psql -c "create database makeit_advisor_harden_check;"
--   sudo -u postgres psql -d makeit_advisor_harden_check -v ON_ERROR_STOP=1 \
--     -f scripts/verify-security-advisor-hardening.sql
--
\set ON_ERROR_STOP on

do $$
begin
  if current_database() <> 'makeit_advisor_harden_check' then
    raise exception
      'Refusing to run on %. Create a scratch database named makeit_advisor_harden_check.',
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

grant usage on schema public to anon, authenticated, service_role;

-- Search-path functions (mutable today).
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create function public.touch_subscriptions_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end; $$;
create function public.tier_for_balance(balance bigint) returns text language sql immutable as $$
  select 'Lifter'; $$;
create function public.backlog_set_completed_at() returns trigger language plpgsql as $$
begin return new; end; $$;
create function public.get_hrv_distinct_day_count(p_member_id uuid) returns integer language sql as $$
  select 0; $$;
create function public.touch_science_items_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create function public.protect_invite_consumed_at() returns trigger language plpgsql as $$
begin return new; end; $$;
create function public.protect_member_privileges() returns trigger language plpgsql as $$
begin return new; end; $$;

-- Trigger / event-trigger SECURITY DEFINER functions.
create function public.award_hrv_sync_streak_reps() returns trigger
  language plpgsql security definer set search_path = public as $$
begin return new; end; $$;
create function public.award_nutrition_log_reps() returns trigger
  language plpgsql security definer set search_path = public as $$
begin return new; end; $$;
create function public.bump_conversation_last_message() returns trigger
  language plpgsql security definer set search_path = public as $$
begin return new; end; $$;
create function public.bump_tier_after_reps_change() returns trigger
  language plpgsql security definer set search_path = public as $$
begin return null; end; $$;
create function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
begin return new; end; $$;
create function public.log_pejlemaerke_change() returns trigger
  language plpgsql security definer set search_path = public as $$
begin return new; end; $$;
create function public.rls_auto_enable() returns event_trigger
  language plpgsql security definer set search_path = pg_catalog as $$
begin end; $$;

-- RPC / RLS helpers.
create function public.award_session_reps(p_session_id uuid) returns integer
  language plpgsql security definer set search_path = public as $$
begin return 0; end; $$;
create function public.consume_invite(p_code text) returns boolean
  language plpgsql security definer set search_path = public as $$
begin return false; end; $$;
create function public.hrv_member_shares_with_coach(p_member_id uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select false; $$;
create function public.is_current_user_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select false; $$;
create function public.is_current_user_coach() returns boolean
  language sql stable security definer set search_path = public as $$
  select false; $$;
create function public.is_current_user_invite_admitted() returns boolean
  language sql stable security definer set search_path = public as $$
  select false; $$;
create function public.is_current_user_munk() returns boolean
  language sql stable security definer set search_path = public as $$
  select false; $$;
create function public.is_invite_valid(p_code text) returns boolean
  language sql security definer set search_path = public as $$
  select false; $$;
create function public.mind_check_visible_to(viewer uuid, owner uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select false; $$;
create function public.redeem_reward(p_reward_id uuid) returns uuid
  language plpgsql security definer set search_path = public as $$
begin return p_reward_id; end; $$;

-- Reproduce the live default: PUBLIC + API roles can execute.
grant execute on all functions in schema public to public, anon, authenticated, service_role;

\ir ../supabase/migrations/0074_security_advisor_hardening.sql

create function pg_temp.public_can_execute(fn text) returns boolean
language sql as $$
  select exists (
    select 1
    from pg_proc p
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) as a
    where p.oid = fn::regprocedure
      and a.grantee = 0
      and a.privilege_type = 'EXECUTE'
  );
$$;

do $$
declare
  fn text;
  search_path_fns text[] := array[
    'public.touch_updated_at()',
    'public.touch_subscriptions_updated_at()',
    'public.tier_for_balance(bigint)',
    'public.backlog_set_completed_at()',
    'public.get_hrv_distinct_day_count(uuid)',
    'public.touch_science_items_updated_at()',
    'public.protect_invite_consumed_at()',
    'public.protect_member_privileges()'
  ];
  trigger_fns text[] := array[
    'public.award_hrv_sync_streak_reps()',
    'public.award_nutrition_log_reps()',
    'public.bump_conversation_last_message()',
    'public.bump_tier_after_reps_change()',
    'public.handle_new_user()',
    'public.log_pejlemaerke_change()',
    'public.rls_auto_enable()'
  ];
  authenticated_keep text[] := array[
    'public.award_session_reps(uuid)',
    'public.consume_invite(text)',
    'public.hrv_member_shares_with_coach(uuid)',
    'public.is_current_user_admin()',
    'public.is_current_user_coach()',
    'public.is_current_user_invite_admitted()',
    'public.is_current_user_munk()',
    'public.mind_check_visible_to(uuid, uuid)',
    'public.redeem_reward(uuid)'
  ];
  cfg text[];
begin
  foreach fn in array search_path_fns loop
    select p.proconfig into cfg
    from pg_proc p
    where p.oid = fn::regprocedure;
    if cfg is null or not exists (
      select 1 from unnest(cfg) as c where c in ('search_path=""', 'search_path=')
    ) then
      raise exception 'search_path not pinned on % (config=%)', fn, cfg;
    end if;
  end loop;

  foreach fn in array trigger_fns loop
    if has_function_privilege('anon', fn, 'EXECUTE') then
      raise exception 'anon can still execute %', fn;
    end if;
    if has_function_privilege('authenticated', fn, 'EXECUTE') then
      raise exception 'authenticated can still execute %', fn;
    end if;
    if pg_temp.public_can_execute(fn) then
      raise exception 'PUBLIC can still execute %', fn;
    end if;
  end loop;

  if has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE') then
    raise exception 'anon can still execute handle_new_user';
  end if;

  foreach fn in array authenticated_keep loop
    if has_function_privilege('anon', fn, 'EXECUTE') then
      raise exception 'anon can still execute %', fn;
    end if;
    if not has_function_privilege('authenticated', fn, 'EXECUTE') then
      raise exception 'authenticated lost execute on %', fn;
    end if;
    if not has_function_privilege('service_role', fn, 'EXECUTE') then
      raise exception 'service_role lost execute on %', fn;
    end if;
  end loop;

  if not has_function_privilege('authenticated', 'public.is_current_user_coach()', 'EXECUTE') then
    raise exception 'authenticated lost execute on is_current_user_coach';
  end if;

  if not has_function_privilege('anon', 'public.is_invite_valid(text)', 'EXECUTE') then
    raise exception 'anon lost execute on is_invite_valid';
  end if;
  if not has_function_privilege('authenticated', 'public.is_invite_valid(text)', 'EXECUTE') then
    raise exception 'authenticated lost execute on is_invite_valid';
  end if;
  if pg_temp.public_can_execute('public.is_invite_valid(text)') then
    raise exception 'PUBLIC can still execute is_invite_valid';
  end if;
end $$;

select '0074 security advisor hardening checks passed' as result;
