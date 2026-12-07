-- 0072_security_invoker_views.sql
--
-- Security fix. Postgres creates views as security definer: the
-- underlying tables are checked as the view owner (postgres, which
-- bypasses RLS), not as the role running the query. Supabase's
-- advisor flags that as security_definer_view (ERROR) for every view
-- left in public.
--
-- Three views are exposed to the Data API:
--   member_reps_balance          — grant select to authenticated (0001)
--   member_active_subscriptions  — grant select to authenticated (0005),
--                                  includes stripe_subscription_id
--   adaptive_outcomes_v0         — created in public (0041); default
--                                  privileges grant it to the API roles
--
-- Any logged-in member can therefore read every member's reps balance
-- and active subscription, and every adaptive outcome, by selecting
-- the view. anon can do the same wherever those default grants landed.
--
-- security_invoker makes the caller's grants and RLS apply.
-- Subscriptions and adaptive outcomes are already row-scoped by the
-- policies on their base tables (own read, plus coach read). Reps
-- balance is not: its grain is public.members, which every
-- authenticated user can read, left-joined to the ledger. Invoker
-- mode would still emit one row per member and report balance 0
-- wherever the ledger policy hides the deltas. The replacement below
-- keeps a row for the caller (including a real 0) and for coaches
-- (0004 "coach read reps_transactions" supplies the sum). Server
-- roles keep the full set; they are not a member JWT.
--
-- Designed for local `npm run db:reset`. Do not apply to live until
-- Tom explicitly accepts `npm run db:push`.

alter view public.member_active_subscriptions set (security_invoker = on);
alter view public.adaptive_outcomes_v0 set (security_invoker = on);

create or replace view public.member_reps_balance
with (security_invoker = on) as
select m.id as member_id,
       coalesce(sum(t.delta), 0)::integer as balance
from public.members m
left join public.reps_transactions t on t.member_id = m.id
where m.id = (select auth.uid())
   or (select public.is_current_user_coach())
   or current_user in ('postgres', 'supabase_admin', 'service_role')
group by m.id;

-- CREATE OR REPLACE does not always apply view options on an existing
-- view. Set the option explicitly so the advisor sees it either way.
alter view public.member_reps_balance set (security_invoker = on);

comment on view public.member_active_subscriptions is
  'Active subs (trialing, active, past_due). security_invoker: a member sees their own rows, a coach sees the crew, via the subscriptions policies.';

comment on view public.member_reps_balance is
  'Reps balance per visible member. security_invoker, and the caller only sees their own row unless they are a coach or a server role.';

comment on view public.adaptive_outcomes_v0 is
  'Adaptive modifier joined to session outcome. security_invoker: RLS on hrv_session_modifiers, sessions, session_sets, session_exercises and hrv_readings applies to the caller.';

-- Drop the API grants that do not belong on these views, then put
-- back the two roles that do. authenticated is what the member and
-- coach clients use. service_role is the server bypass (crons,
-- webhooks) and must keep seeing every row. A grant that existed
-- only through PUBLIC is removed by the revoke and restored here
-- for those two roles only.
revoke all on table
  public.member_reps_balance,
  public.member_active_subscriptions,
  public.adaptive_outcomes_v0
from anon, public;

grant select on
  public.member_reps_balance,
  public.member_active_subscriptions,
  public.adaptive_outcomes_v0
to authenticated;

grant select on
  public.member_reps_balance,
  public.member_active_subscriptions,
  public.adaptive_outcomes_v0
to service_role;
