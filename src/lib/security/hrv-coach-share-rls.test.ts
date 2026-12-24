/**
 * Contract for migration 0073.
 *
 * CI has no Postgres. The queries that prove a coach can read an
 * opted-in member, and that opted-out / missing-settings / non-coach
 * callers still see nothing, live in
 * scripts/verify-hrv-coach-share-rls.sql (run on a scratch database;
 * see the header). This file locks the migration text and the
 * session-client coach consumers so a later edit cannot put the
 * policies back on a hrv_settings subquery or route them through the
 * service role.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const MIGRATION = read("../../../supabase/migrations/0073_hrv_coach_share_helper.sql");

const POLICIES = [
  ["hrv_readings", "coach_reads_opted_readings"],
  ["hrv_lifestyle_logs", "coach_reads_opted_lifestyle_logs"],
  ["hrv_weekly_insights", "coach_reads_opted_weekly_insights"],
  ["hrv_session_modifiers", "coach_reads_opted_session_modifiers"],
  ["hrv_alerts", "coach_reads_opted_alerts"],
  ["hrv_alerts", "coach_updates_opted_alerts"],
  ["hrv_streak_events", "coach_reads_streak_events"],
] as const;

describe("HRV coach share helper (0073)", () => {
  it("defines a security definer helper with a pinned empty search_path", () => {
    expect(MIGRATION).toContain(
      "create or replace function public.hrv_member_shares_with_coach(p_member_id uuid)",
    );
    expect(MIGRATION).toContain("security definer");
    expect(MIGRATION).toContain("set search_path = ''");
    expect(MIGRATION).toContain("public.is_current_user_invite_admitted()");
    expect(MIGRATION).toContain("public.is_current_user_coach()");
    expect(MIGRATION).toContain("from public.hrv_settings as s");
    expect(MIGRATION).toContain("s.share_to_coach is true");
  });

  it("revokes PUBLIC and anon, and grants execute to authenticated", () => {
    expect(MIGRATION).toContain(
      "revoke all on function public.hrv_member_shares_with_coach(uuid) from public, anon",
    );
    expect(MIGRATION).toContain(
      "grant execute on function public.hrv_member_shares_with_coach(uuid) to authenticated",
    );
    expect(MIGRATION).not.toMatch(/grant execute[\s\S]{0,120}to anon/);
    expect(MIGRATION).not.toMatch(/grant execute[\s\S]{0,120}to public/);
  });

  it.each(POLICIES)("rewrites %s policy %s onto the helper", (table, policy) => {
    expect(MIGRATION).toContain(`drop policy if exists "${policy}" on public.${table}`);
    expect(MIGRATION).toContain(`create policy "${policy}" on public.${table}`);
    expect(MIGRATION).toContain(
      `public.hrv_member_shares_with_coach(${table}.member_id)`,
    );
  });

  it("does not open hrv_settings to coaches or add a view", () => {
    expect(MIGRATION).not.toMatch(/create policy[\s\S]{0,80}on public\.hrv_settings/);
    expect(MIGRATION).not.toMatch(/create (or replace )?view/i);
    expect(MIGRATION).not.toContain("security_invoker");
  });

  it("does not rewrite the migrations that created the broken policies", () => {
    const moduleSql = read("../../../supabase/migrations/0032_hrv_module.sql");
    const consentSql = read("../../../supabase/migrations/0068_hrv_share_consent.sql");
    expect(moduleSql).toContain('create policy "members_own_settings"');
    expect(moduleSql).toContain("from public.hrv_settings s");
    expect(consentSql).toContain('create policy "coach_reads_opted_alerts"');
    expect(consentSql).toContain("from public.hrv_settings s");
    expect(moduleSql).not.toContain("hrv_member_shares_with_coach");
    expect(consentSql).not.toContain("hrv_member_shares_with_coach");
  });

  it("keeps coach queue reads on the session client", () => {
    const coach = read("../data/coach.ts");
    const queue = read("../../app/coach/queue/actions.ts");
    const school = read("../../app/(app)/coach-school/actions.ts");
    expect(coach).toContain('from "@/lib/supabase/server"');
    expect(coach).toContain('.from("hrv_alerts")');
    expect(coach).not.toContain("createServiceClient");
    expect(queue).toContain('.from("hrv_alerts")');
    expect(school).toContain('.from("hrv_alerts")');
  });

  it("points at the scratch-database proof", () => {
    const script = read("../../../scripts/verify-hrv-coach-share-rls.sql");
    expect(script).toContain("makeit_hrv_rls_check");
    expect(script).toContain("0073_hrv_coach_share_helper.sql");
    expect(script).toContain("coach can read a member who has not shared HRV");
    expect(script).toContain("member enumerated another member consent via the helper");
  });
});
