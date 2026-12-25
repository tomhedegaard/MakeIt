/**
 * In-memory nutrition logs for demo mode (no Supabase).
 *
 * Server actions and RSC loaders share this process-local store so a
 * saved "Spiste noget andet" meal updates today's totals on /nutrition
 * and /dashboard without a backend. Cleared on process restart.
 */
import type { NutritionLog } from "@/lib/data/nutrition";

export type DemoNutritionLog = NutritionLog & {
  carbsG: number | null;
  fatG: number | null;
};

const logsByMember = new Map<string, DemoNutritionLog[]>();
const estimateCalls = new Map<string, number[]>();

const DAY_MS = 24 * 60 * 60 * 1000;

export function resetDemoNutritionStore() {
  logsByMember.clear();
  estimateCalls.clear();
}

export function listDemoLogs(memberId: string, fromDate: string, toDate: string): DemoNutritionLog[] {
  return (logsByMember.get(memberId) ?? [])
    .filter((log) => log.loggedForDate >= fromDate && log.loggedForDate <= toDate)
    .slice()
    .sort((a, b) => (a.loggedForDate < b.loggedForDate ? 1 : a.loggedForDate > b.loggedForDate ? -1 : 0));
}

export function insertDemoLog(log: DemoNutritionLog): DemoNutritionLog {
  const list = logsByMember.get(log.memberId) ?? [];
  list.push(log);
  logsByMember.set(log.memberId, list);
  return log;
}

/** Demo cap for HQ estimates: 20 calls per member per rolling day. */
export function demoEstimateCallAllowed(memberId: string, now = Date.now()): boolean {
  const recent = (estimateCalls.get(memberId) ?? []).filter((t) => now - t < DAY_MS);
  estimateCalls.set(memberId, recent);
  return recent.length < 20;
}

export function recordDemoEstimateCall(memberId: string, now = Date.now()) {
  const recent = (estimateCalls.get(memberId) ?? []).filter((t) => now - t < DAY_MS);
  recent.push(now);
  estimateCalls.set(memberId, recent);
}
