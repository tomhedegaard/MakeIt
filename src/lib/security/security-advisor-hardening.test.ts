/**
 * Contract for migration 0074.
 *
 * CI has no Postgres. The queries that prove search_path is pinned
 * and that anon/authenticated lost EXECUTE on trigger functions live
 * in scripts/verify-security-advisor-hardening.sql (run on a scratch
 * database; see the header). This file locks the migration text and
 * the application callers so a later edit cannot reopen the grants
 * or drop the invite-time anon check.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const root = fileURLToPath(new URL("../../../", import.meta.url));
const MIGRATION = read(
  "../../../supabase/migrations/0074_security_advisor_hardening.sql",
);

const SEARCH_PATH_FUNCTIONS = [
  "public.touch_updated_at()",
  "public.touch_subscriptions_updated_at()",
  "public.tier_for_balance(bigint)",
  "public.backlog_set_completed_at()",
  "public.get_hrv_distinct_day_count(uuid)",
  "public.touch_science_items_updated_at()",
  "public.protect_invite_consumed_at()",
  "public.protect_member_privileges()",
] as const;

const TRIGGER_FUNCTIONS = [
  "public.award_hrv_sync_streak_reps()",
  "public.award_nutrition_log_reps()",
  "public.bump_conversation_last_message()",
  "public.bump_tier_after_reps_change()",
  "public.handle_new_user()",
  "public.log_pejlemaerke_change()",
] as const;

const AUTHENTICATED_KEEP = [
  "public.award_session_reps(uuid)",
  "public.redeem_reward(uuid)",
  "public.consume_invite(text)",
  "public.is_current_user_admin()",
  "public.is_current_user_coach()",
  "public.is_current_user_munk()",
  "public.is_current_user_invite_admitted()",
  "public.mind_check_visible_to(uuid, uuid)",
  "public.hrv_member_shares_with_coach(uuid)",
] as const;

const RPC_CALLERS: Record<string, readonly string[]> = {
  "src/lib/data/hrv.ts": ["get_hrv_distinct_day_count"],
  "src/lib/data/invites.ts": [
    "is_invite_valid",
    "is_current_user_invite_admitted",
    "consume_invite",
  ],
  "src/app/(app)/reps/actions.ts": ["redeem_reward"],
  "src/app/(app)/session/[id]/actions.ts": ["award_session_reps"],
};

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(path);
  }
  return out;
}

function rpcNames(text: string): string[] {
  const names = new Set<string>();
  const re = /\.rpc\(\s*["']([a-z0-9_]+)["']/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) names.add(match[1]);
  return [...names];
}

describe("security advisor hardening (0074)", () => {
  it.each(SEARCH_PATH_FUNCTIONS)("pins search_path on %s", (fn) => {
    expect(MIGRATION).toContain(`alter function ${fn} set search_path = ''`);
  });

  it.each(TRIGGER_FUNCTIONS)(
    "revokes client EXECUTE on trigger function %s",
    (fn) => {
      expect(MIGRATION).toContain(
        `revoke all on function ${fn} from public, anon, authenticated`,
      );
      expect(MIGRATION).toContain(`grant execute on function ${fn} to service_role`);
    },
  );

  it("hardens live-only rls_auto_enable only when the function exists", () => {
    expect(MIGRATION).toContain("p.proname = 'rls_auto_enable'");
    expect(MIGRATION).toContain(
      "revoke all on function public.rls_auto_enable() from public, anon, authenticated",
    );
    expect(MIGRATION).toContain(
      "grant execute on function public.rls_auto_enable() to service_role",
    );
  });

  it.each(AUTHENTICATED_KEEP)(
    "drops anon/PUBLIC on %s and keeps authenticated",
    (fn) => {
      expect(MIGRATION).toContain(
        `revoke all on function ${fn} from public, anon`,
      );
      expect(MIGRATION).toContain(
        `grant execute on function ${fn} to authenticated, service_role`,
      );
    },
  );

  it("keeps is_invite_valid executable by anon for pre-auth signup", () => {
    expect(MIGRATION).toContain(
      "revoke all on function public.is_invite_valid(text) from public",
    );
    expect(MIGRATION).toContain(
      "grant execute on function public.is_invite_valid(text) to anon, authenticated, service_role",
    );
    expect(MIGRATION).not.toMatch(
      /revoke all on function public\.is_invite_valid\(text\) from public, anon/,
    );
  });

  it("does not rewrite invite_codes RLS or add a client policy", () => {
    expect(MIGRATION).not.toMatch(
      /(?:alter|create|drop|grant|revoke)\s+[\s\S]{0,80}invite_codes/i,
    );
    expect(MIGRATION).not.toMatch(/create policy/i);
    const init = read("../../../supabase/migrations/0001_init.sql");
    expect(init).toContain("alter table public.invite_codes       enable row level security");
    expect(init).toContain(
      "-- Invite codes: only service role (no client policies = denied)",
    );
  });

  it("does not rewrite the migrations that created the flagged functions", () => {
    expect(read("../../../supabase/migrations/0001_init.sql")).toContain(
      "create or replace function public.touch_updated_at()",
    );
    expect(read("../../../supabase/migrations/0002_session_actions.sql")).toContain(
      "grant execute on function public.is_invite_valid(text) to anon, authenticated",
    );
    expect(read("../../../supabase/migrations/0059_invite_consumed_gate.sql")).toContain(
      "create or replace function public.handle_new_user()",
    );
    expect(read("../../../supabase/migrations/0063_makeit_ung.sql")).toContain(
      "create or replace function public.protect_member_privileges()",
    );
    expect(read("../../../supabase/migrations/0073_hrv_coach_share_helper.sql")).toContain(
      "grant execute on function public.hrv_member_shares_with_coach(uuid) to authenticated",
    );
  });

  it("keeps the live RPC callers on the session client", () => {
    const found = new Map<string, string[]>();
    for (const file of walk(join(root, "src"))) {
      const rel = relative(root, file).split("\\").join("/");
      if (rel.endsWith(".test.ts") || rel.endsWith(".test.tsx")) continue;
      const names = rpcNames(readFileSync(file, "utf8"));
      if (names.length > 0) found.set(rel, names.sort());
    }

    expect(Object.fromEntries(found)).toEqual(
      Object.fromEntries(
        Object.entries(RPC_CALLERS).map(([file, names]) => [file, [...names].sort()]),
      ),
    );

    const invites = read("../data/invites.ts");
    expect(invites).toContain('from "@/lib/supabase/server"');
    expect(invites).toContain('supabase.rpc("is_invite_valid"');
    expect(read("../../app/login/actions.ts")).toContain("fetchInviteValidity");
    expect(read("../../app/auth/callback/route.ts")).toContain("fetchInviteAdmitted");
    expect(read("../../app/(app)/session/[id]/actions.ts")).toContain(
      'supabase.rpc("award_session_reps"',
    );
    expect(read("../../app/(app)/reps/actions.ts")).toContain(
      'supabase.rpc("redeem_reward"',
    );
  });

  it("points at the scratch-database proof", () => {
    const script = read("../../../scripts/verify-security-advisor-hardening.sql");
    expect(script).toContain("makeit_advisor_harden_check");
    expect(script).toContain("0074_security_advisor_hardening.sql");
    expect(script).toContain("anon can still execute handle_new_user");
    expect(script).toContain("anon lost execute on is_invite_valid");
    expect(script).toContain("authenticated lost execute on is_current_user_coach");
  });
});
