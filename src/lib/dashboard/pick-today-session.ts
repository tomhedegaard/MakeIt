/**
 * Shared dashboard «today» session pick.
 *
 * Header / Today-prose, the session card, and the week-strip pulse must
 * describe the same pas. Calendar-today wins. An unfinished pas from a
 * previous day is returned separately so I dag and Træn can surface it
 * without treating it as today's new workout.
 */

import type { TodayProseSession, TodaySessionState } from "@/lib/dashboard/today-prose";
import type { SessionStatus } from "@/lib/workout";

export type TodaySessionCandidate = {
  id: string;
  status: SessionStatus;
  scheduledFor: string | null;
  dayLabel: string | null;
  title: string;
};

const OPEN: ReadonlySet<SessionStatus> = new Set(["scheduled", "active"]);

const STATUS_RANK: Record<SessionStatus, number> = {
  active: 0,
  scheduled: 1,
  completed: 2,
  skipped: 3,
};

export function isOpenSessionStatus(status: SessionStatus): boolean {
  return OPEN.has(status);
}

export function sessionStateFromStatus(status: SessionStatus): TodaySessionState {
  if (status === "completed") return "done";
  if (status === "skipped") return "skipped";
  return "assigned";
}

export function compareScheduledAsc(
  a: string | null,
  b: string | null,
): number {
  if (a === b) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return a < b ? -1 : a > b ? 1 : 0;
}

export function preferSessionForDate<T extends { status: SessionStatus }>(
  current: T,
  incoming: T,
): T {
  return STATUS_RANK[incoming.status] < STATUS_RANK[current.status]
    ? incoming
    : current;
}

/** True when the pas is dated before Copenhagen today. */
export function isStaleSessionDate(
  scheduledFor: string | null | undefined,
  todayIso: string,
): boolean {
  return scheduledFor != null && scheduledFor < todayIso;
}

function pickFirst<T>(
  rows: T[],
  compare: (a: T, b: T) => number,
): T | null {
  if (rows.length === 0) return null;
  return rows.slice().sort(compare)[0] ?? null;
}

/**
 * One session for Today surfaces.
 *
 * 1. An `active` pas dated Copenhagen today (member is in it).
 * 2. Earliest still-open session dated today.
 * 3. The Copenhagen-today row (done / skipped) so prose can close the day.
 * 4. Earliest future open session (next upcoming).
 * 5. Nothing → rest / empty card.
 *
 * An unfinished pas from a previous day is never auto-picked as today.
 * Call `pickStaleUnfinishedSession` and surface it with its date.
 */
export function pickDashboardTodaySession<T extends TodaySessionCandidate>(
  rows: T[],
  todayIso: string,
): T | null {
  const activeToday = rows.filter(
    (row) => row.status === "active" && row.scheduledFor === todayIso,
  );
  const activePick = pickFirst(activeToday, (a, b) => a.id.localeCompare(b.id));
  if (activePick) return activePick;

  const dueOpen = rows.filter(
    (row) =>
      isOpenSessionStatus(row.status) && row.scheduledFor === todayIso,
  );
  const duePick = pickFirst(dueOpen, (a, b) =>
    compareScheduledAsc(a.scheduledFor, b.scheduledFor),
  );
  if (duePick) return duePick;

  const onToday = rows.filter((row) => row.scheduledFor === todayIso);
  const todayPick = pickFirst(onToday, (a, b) => {
    const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rank !== 0) return rank;
    return a.id.localeCompare(b.id);
  });
  if (todayPick) return todayPick;

  const futureOpen = rows.filter(
    (row) =>
      isOpenSessionStatus(row.status) &&
      (row.scheduledFor == null || row.scheduledFor > todayIso),
  );
  return pickFirst(futureOpen, (a, b) =>
    compareScheduledAsc(a.scheduledFor, b.scheduledFor),
  );
}

/**
 * Oldest still-open pas dated before Copenhagen today.
 * Active leftovers win over merely scheduled ones on the same date.
 */
export function pickStaleUnfinishedSession<T extends TodaySessionCandidate>(
  rows: T[],
  todayIso: string,
): T | null {
  const stale = rows.filter(
    (row) =>
      isOpenSessionStatus(row.status) &&
      isStaleSessionDate(row.scheduledFor, todayIso),
  );
  return pickFirst(stale, (a, b) => {
    const byDate = compareScheduledAsc(a.scheduledFor, b.scheduledFor);
    if (byDate !== 0) return byDate;
    const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
    if (rank !== 0) return rank;
    return a.id.localeCompare(b.id);
  });
}

export function todayProseSessionFromPick(
  row: TodaySessionCandidate | null,
): TodayProseSession {
  if (!row) return { state: "rest", dayLabel: null };
  const label = (row.dayLabel ?? row.title)?.trim() || null;
  return {
    state: sessionStateFromStatus(row.status),
    dayLabel: label,
  };
}

/**
 * Week-strip pulse follows the picked session when that date is in
 * the visible week. Otherwise it stays on the Copenhagen calendar day.
 */
export function weekStripPulseIso(
  pickedScheduledFor: string | null | undefined,
  calendarToday: string,
  weekIsos: readonly string[],
): string {
  if (pickedScheduledFor && weekIsos.includes(pickedScheduledFor)) {
    return pickedScheduledFor;
  }
  return calendarToday;
}
