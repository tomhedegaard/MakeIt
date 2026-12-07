/**
 * Contract for migration 0072.
 *
 * CI has no Postgres. The queries that prove a member cannot read
 * another member's rows, and that own / coach / service_role access
 * still returns the right balances, live in
 * scripts/verify-security-invoker-views.sql (run on a scratch
 * database; see the header). This file locks the migration text and
 * the application consumers so a later edit cannot put the views
 * back on the owner's rights or route them through the service role.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const root = fileURLToPath(new URL("../../../", import.meta.url));
const MIGRATION = read("../../../supabase/migrations/0072_security_invoker_views.sql");

const VIEWS = [
  "member_reps_balance",
  "member_active_subscriptions",
  "adaptive_outcomes_v0",
] as const;

const CONSUMERS: Record<string, readonly string[]> = {
  "src/lib/data/rewards.ts": ["member_reps_balance"],
  "src/lib/data/dashboard.ts": ["member_reps_balance"],
  "src/lib/data/coach.ts": ["member_reps_balance"],
  "src/lib/data/billing.ts": ["member_active_subscriptions"],
  "src/lib/data/adaptive.ts": ["adaptive_outcomes_v0"],
};

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

function queries(text: string, view: string): boolean {
  return text.includes(`.from("${view}")`) || text.includes(`.from('${view}')`);
}

describe("security invoker views (0072)", () => {
  it.each(VIEWS)("sets security_invoker on %s", (view) => {
    expect(MIGRATION).toContain(
      `alter view public.${view} set (security_invoker = on)`,
    );
  });

  it("keeps a reps row for the caller or a coach, not for every member", () => {
    expect(MIGRATION).toContain("with (security_invoker = on)");
    expect(MIGRATION).toContain("m.id = (select auth.uid())");
    expect(MIGRATION).toContain("(select public.is_current_user_coach())");
    expect(MIGRATION).toContain(
      "current_user in ('postgres', 'supabase_admin', 'service_role')",
    );
  });

  it("leaves select with authenticated and service_role, and takes it from anon", () => {
    expect(MIGRATION).toContain("from anon, public");
    expect(MIGRATION).toContain("to authenticated");
    expect(MIGRATION).toContain("to service_role");
    expect(MIGRATION).not.toMatch(/grant[\s\S]{0,240}to anon/);
    expect(MIGRATION).not.toMatch(/grant[\s\S]{0,240}to public/);
  });

  it("does not rewrite the migrations that created the views", () => {
    const init = read("../../../supabase/migrations/0001_init.sql");
    const subs = read("../../../supabase/migrations/0005_subscriptions.sql");
    const adaptive = read("../../../supabase/migrations/0041_adaptive_engine_v0.sql");
    expect(init).toContain("create or replace view public.member_reps_balance as");
    expect(subs).toContain("create or replace view public.member_active_subscriptions as");
    expect(adaptive).toContain("create or replace view public.adaptive_outcomes_v0 as");
    expect(init).not.toContain("security_invoker");
    expect(subs).not.toContain("security_invoker");
    expect(adaptive).not.toContain("security_invoker");
    expect(init).toContain('create policy "reps read own"');
    expect(read("../../../supabase/migrations/0004_coach.sql")).toContain(
      'create policy "coach read reps_transactions"',
    );
    expect(subs).toContain('create policy "subscriptions: own read"');
    expect(subs).toContain('create policy "subscriptions: coach read"');
    expect(adaptive).not.toContain("grant select");
  });

  it("is only read through the user client, filtered to a member id", () => {
    const found = new Map<string, string[]>();
    for (const file of walk(join(root, "src"))) {
      const rel = relative(root, file).split("\\").join("/");
      const text = readFileSync(file, "utf8");
      const views = VIEWS.filter((view) => queries(text, view));
      if (views.length > 0) found.set(rel, views);
    }

    expect(Object.fromEntries(found)).toEqual(CONSUMERS);

    for (const rel of Object.keys(CONSUMERS)) {
      const text = readFileSync(join(root, rel), "utf8");
      expect(text, rel).toContain('from "@/lib/supabase/server"');
      expect(text, rel).not.toContain("createServiceClient");
      expect(text, rel).not.toContain("@/lib/supabase/service");
      expect(text, rel).toContain('.eq("member_id"');
    }
  });

  it("points at the scratch-database proof", () => {
    const script = read("../../../scripts/verify-security-invoker-views.sql");
    expect(script).toContain("makeit_view_rls_check");
    expect(script).toContain("0072_security_invoker_views.sql");
    expect(script).toContain("member A can read another member reps row");
    expect(script).toContain("member A can read another member adaptive row");
  });
});
