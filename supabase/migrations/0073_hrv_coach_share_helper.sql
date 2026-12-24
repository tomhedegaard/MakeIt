-- 0073_hrv_coach_share_helper.sql
--
-- Coach HRV policies (0032, tightened in 0068) admit a row only when
--   exists (
--     select 1 from hrv_settings s
--     where s.member_id = <row>.member_id and s.share_to_coach = true
--   )
-- Postgres applies RLS to tables named in a policy expression.
-- hrv_settings is readable only through members_own_settings
-- (member_id = auth.uid()) plus the restrictive invite_admitted_only
-- gate, so a coach subquery for another member returns no row. Every
-- opted-in share is invisible, including members who did consent.
-- scripts/verify-security-invoker-views.sql already records that the
-- coach side of those policies is empty.
--
-- Opening hrv_settings to coaches would also expose cycle tracking,
-- adaptive-program flags, and the consent timestamp. This helper
-- returns one boolean: the caller is an admitted coach, and that
-- member currently has share_to_coach = true. A missing settings row
-- and share_to_coach = false both return false. Non-coaches always
-- get false, so the RPC cannot be used to enumerate consent.
--
-- SECURITY DEFINER is required so the lookup bypasses hrv_settings
-- RLS. The function stays in public because every other policy helper
-- in this schema already lives there (is_current_user_coach, 0004).
-- search_path is pinned and every name is schema-qualified.
--
-- Designed for local `npm run db:reset`. Do not apply to live until
-- Tom explicitly accepts `npm run db:push`.

create or replace function public.hrv_member_shares_with_coach(p_member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_member_id is not null
    and (select public.is_current_user_invite_admitted())
    and (select public.is_current_user_coach())
    and exists (
      select 1
      from public.hrv_settings as s
      where s.member_id = p_member_id
        and s.share_to_coach is true
    );
$$;

comment on function public.hrv_member_shares_with_coach(uuid) is
  'True only when the caller is an admitted coach and the member currently shares HRV (hrv_settings.share_to_coach). Missing row or share_to_coach = false returns false. Non-coaches always get false.';

revoke all on function public.hrv_member_shares_with_coach(uuid) from public, anon;
grant execute on function public.hrv_member_shares_with_coach(uuid) to authenticated;
grant execute on function public.hrv_member_shares_with_coach(uuid) to service_role;

-- Recreate the seven coach policies so they call the helper instead of
-- subquerying hrv_settings under the coach JWT.

drop policy if exists "coach_reads_opted_readings" on public.hrv_readings;
create policy "coach_reads_opted_readings" on public.hrv_readings
  for select using (
    public.hrv_member_shares_with_coach(hrv_readings.member_id)
  );

drop policy if exists "coach_reads_opted_lifestyle_logs" on public.hrv_lifestyle_logs;
create policy "coach_reads_opted_lifestyle_logs" on public.hrv_lifestyle_logs
  for select using (
    public.hrv_member_shares_with_coach(hrv_lifestyle_logs.member_id)
  );

drop policy if exists "coach_reads_opted_weekly_insights" on public.hrv_weekly_insights;
create policy "coach_reads_opted_weekly_insights" on public.hrv_weekly_insights
  for select using (
    public.hrv_member_shares_with_coach(hrv_weekly_insights.member_id)
  );

drop policy if exists "coach_reads_opted_session_modifiers" on public.hrv_session_modifiers;
create policy "coach_reads_opted_session_modifiers" on public.hrv_session_modifiers
  for select using (
    public.hrv_member_shares_with_coach(hrv_session_modifiers.member_id)
  );

drop policy if exists "coach_reads_opted_alerts" on public.hrv_alerts;
create policy "coach_reads_opted_alerts" on public.hrv_alerts
  for select using (
    public.hrv_member_shares_with_coach(hrv_alerts.member_id)
  );

drop policy if exists "coach_updates_opted_alerts" on public.hrv_alerts;
create policy "coach_updates_opted_alerts" on public.hrv_alerts
  for update using (
    public.hrv_member_shares_with_coach(hrv_alerts.member_id)
  )
  with check (
    public.hrv_member_shares_with_coach(hrv_alerts.member_id)
  );

drop policy if exists "coach_reads_streak_events" on public.hrv_streak_events;
create policy "coach_reads_streak_events" on public.hrv_streak_events
  for select using (
    public.hrv_member_shares_with_coach(hrv_streak_events.member_id)
  );
