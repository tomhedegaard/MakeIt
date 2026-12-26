-- 0074_security_advisor_hardening.sql
--
-- Close the live Security Advisor findings that a migration can fix
-- without changing signup, RLS, or RPC behaviour:
--
--   1. function_search_path_mutable (8 functions)
--   2. anon / authenticated EXECUTE on SECURITY DEFINER functions
--      that clients do not need
--
-- Bodies of the eight search_path functions already touch only
-- NEW/OLD, pg_catalog builtins, or schema-qualified public names, so
-- ALTER FUNCTION ... SET search_path = '' is enough.
--
-- Trigger EXECUTE is checked at CREATE TRIGGER time, not when the
-- trigger fires, so revoking anon/authenticated EXECUTE on trigger
-- functions does not break DML, signup (handle_new_user), or the
-- live ensure_rls event trigger (rls_auto_enable).
--
-- RLS policy expressions *do* require the querying role to hold
-- EXECUTE, so the helpers used by policies keep GRANT to
-- authenticated. award_session_reps, consume_invite, redeem_reward,
-- is_current_user_invite_admitted, and is_invite_valid stay callable
-- by the roles the app already uses.
--
-- is_invite_valid stays granted to anon: login/actions.ts validates
-- the invite *before* a session exists, through the anon-key server
-- client (src/lib/data/invites.ts fetchInviteValidity).
--
-- invite_codes keeps RLS enabled and zero policies (0001). That
-- deny-all for anon/authenticated is intentional; clients go through
-- is_invite_valid / consume_invite / service_role.
--
-- Leaked-password protection is an Auth dashboard setting, not SQL.
--
-- Designed for local `npm run db:reset`. Do not apply to live until
-- Tom explicitly accepts `npm run db:push`.

-- ---------------------------------------------------------------- *
-- 1) Pin search_path on the eight advisor-flagged functions
-- ---------------------------------------------------------------- *

alter function public.touch_updated_at() set search_path = '';
alter function public.touch_subscriptions_updated_at() set search_path = '';
alter function public.tier_for_balance(bigint) set search_path = '';
alter function public.backlog_set_completed_at() set search_path = '';
alter function public.get_hrv_distinct_day_count(uuid) set search_path = '';
alter function public.touch_science_items_updated_at() set search_path = '';
alter function public.protect_invite_consumed_at() set search_path = '';
alter function public.protect_member_privileges() set search_path = '';

-- ---------------------------------------------------------------- *
-- 2) Trigger / event-trigger SECURITY DEFINER functions
--    Not a client RPC surface. Keep owner + service_role.
-- ---------------------------------------------------------------- *

revoke all on function public.award_hrv_sync_streak_reps() from public, anon, authenticated;
revoke all on function public.award_nutrition_log_reps() from public, anon, authenticated;
revoke all on function public.bump_conversation_last_message() from public, anon, authenticated;
revoke all on function public.bump_tier_after_reps_change() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.log_pejlemaerke_change() from public, anon, authenticated;

grant execute on function public.award_hrv_sync_streak_reps() to service_role;
grant execute on function public.award_nutrition_log_reps() to service_role;
grant execute on function public.bump_conversation_last_message() to service_role;
grant execute on function public.bump_tier_after_reps_change() to service_role;
grant execute on function public.handle_new_user() to service_role;
grant execute on function public.log_pejlemaerke_change() to service_role;

-- Live-only helper behind event trigger ensure_rls. Absent on a
-- fresh local reset, so skip when the function is missing.
do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'rls_auto_enable'
      and pg_get_function_identity_arguments(p.oid) = ''
  ) then
    revoke all on function public.rls_auto_enable() from public, anon, authenticated;
    grant execute on function public.rls_auto_enable() to service_role;
  end if;
end $$;

-- ---------------------------------------------------------------- *
-- 3) Authenticated RPCs — drop anon / PUBLIC, keep signed-in callers
-- ---------------------------------------------------------------- *

revoke all on function public.award_session_reps(uuid) from public, anon;
grant execute on function public.award_session_reps(uuid) to authenticated, service_role;

revoke all on function public.redeem_reward(uuid) from public, anon;
grant execute on function public.redeem_reward(uuid) to authenticated, service_role;

revoke all on function public.consume_invite(text) from public, anon;
grant execute on function public.consume_invite(text) to authenticated, service_role;

-- ---------------------------------------------------------------- *
-- 4) RLS helpers — authenticated policies need EXECUTE; anon does not
-- ---------------------------------------------------------------- *

revoke all on function public.is_current_user_admin() from public, anon;
grant execute on function public.is_current_user_admin() to authenticated, service_role;

revoke all on function public.is_current_user_coach() from public, anon;
grant execute on function public.is_current_user_coach() to authenticated, service_role;

revoke all on function public.is_current_user_munk() from public, anon;
grant execute on function public.is_current_user_munk() to authenticated, service_role;

revoke all on function public.is_current_user_invite_admitted() from public, anon;
grant execute on function public.is_current_user_invite_admitted() to authenticated, service_role;

revoke all on function public.mind_check_visible_to(uuid, uuid) from public, anon;
grant execute on function public.mind_check_visible_to(uuid, uuid) to authenticated, service_role;

revoke all on function public.hrv_member_shares_with_coach(uuid) from public, anon;
grant execute on function public.hrv_member_shares_with_coach(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- *
-- 5) Pre-auth invite check — anon must keep EXECUTE
-- ---------------------------------------------------------------- *

revoke all on function public.is_invite_valid(text) from public;
grant execute on function public.is_invite_valid(text) to anon, authenticated, service_role;
