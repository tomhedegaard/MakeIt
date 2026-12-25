import type { TodaySessionState } from "@/lib/dashboard/today-prose";

/**
 * What I dag puts in the session slot.
 *
 * An open session for today wins. A rest day with an active program is
 * not "no program chosen": that empty state is only for members who
 * have not started a program. Done / skipped today keeps the existing
 * empty card rather than calling a finished training day a rest day.
 */
export type DashboardTodayHero = "session" | "rest" | "no-program";

export function resolveDashboardTodayHero(input: {
  hasOpenTodaySession: boolean;
  hasActiveProgram: boolean;
  /** `null` when the today-session query is unknown. */
  sessionState: TodaySessionState | null;
}): DashboardTodayHero {
  if (input.hasOpenTodaySession) return "session";
  if (
    input.hasActiveProgram &&
    (input.sessionState === "rest" || input.sessionState === null)
  ) {
    return "rest";
  }
  return "no-program";
}
