/**
 * Træn week strip — the Copenhagen ISO week that contains today.
 *
 * Dates stay on the current calendar week so an unfinished pas from
 * September cannot present Man 07 – Søn 13 as «this week» in December.
 * The pulse follows today's pick when that date sits in the week,
 * otherwise Copenhagen today.
 */

import { isoMondayOf, isoPlusDays } from "@/lib/dates/copenhagen";
import {
  pickDashboardTodaySession,
  preferSessionForDate,
  weekStripPulseIso,
  type TodaySessionCandidate,
} from "@/lib/dashboard/pick-today-session";
import type { SessionStatus } from "@/lib/workout";

export const WEEK_DAY_KEYS = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
] as const;

export type WeekDayKey = (typeof WEEK_DAY_KEYS)[number];

export type WeekDay = {
  /** Mon..Sun key — chrome label resolves from Coaching.week.days */
  dayKey: WeekDayKey;
  /** Day-of-month (1..31) */
  date: number;
  /** YYYY-MM-DD for click-through */
  iso: string;
  /**
   * Compressed session label, e.g. "Squat" / "Push".
   * Exercise names stay as program/exercise proper labels (not translated).
   * Empty string = rest day; the page renders Coaching.week.rest.
   */
  sessionLabel: string;
  /** Session id if a session is scheduled, for the link */
  sessionId: string | null;
  /** Status flags driving the dot variant */
  done: boolean;
  today: boolean;
  rest: boolean;
};

export type WeekStripSession = TodaySessionCandidate;

/**
 * Day-label separators, most preferred first.
 *
 * Labels are written "Dag A · Squat" today, but rows stored before the
 * taste pass still arrive from the database as "Dag A — Squat", so both
 * have to parse. The plain hyphen needs whitespace on both sides, or
 * "Dødløft-teknik" would split inside the word.
 */
const DAY_LABEL_SEPARATORS = [
  /—\s*(.+)$/,
  /–\s*(.+)$/,
  /·\s*(.+)$/,
  /\s-\s+(.+)$/,
];

/** Text after the day-label separator, or `null` when there is none. */
export function dayLabelTail(label: string): string | null {
  for (const separator of DAY_LABEL_SEPARATORS) {
    const tail = label.match(separator)?.[1]?.trim();
    if (tail) return tail;
  }
  return null;
}

/**
 * A stored day label as member copy: "Dag A — Squat" becomes
 * "Dag A · Squat".
 *
 * Labels are written with "·" today, but rows saved before the taste
 * pass still arrive from the database with a dash separator, and
 * today-prose renders the label verbatim. Normalise at render time
 * rather than migrating the table.
 */
export function normalizeDayLabel(label: string): string {
  return label
    .replace(/\s*[—–]\s*/g, " · ")
    // A plain hyphen only separates with whitespace on both sides,
    // or "Dødløft-teknik" would split inside the word.
    .replace(/\s+-\s+/g, " · ")
    .replace(/^\s*·\s*/, "")
    .replace(/\s*·\s*$/, "")
    .trim();
}

export function compressSessionLabel(
  dayLabel: string | null,
  title: string,
): string {
  const candidates = [dayLabel, title].filter(
    (s): s is string => typeof s === "string" && s.length > 0,
  );
  for (const c of candidates) {
    const tail = dayLabelTail(c) ?? c;
    const word = tail.trim().split(/\s+/)[0] ?? tail;
    if (word) return word.slice(0, 12);
  }
  return "-";
}

/**
 * Build Mon..Sun tiles from the member's dated sessions.
 *
 * Always the Copenhagen ISO week of `todayIso`. Sessions outside that
 * week stay off the strip; callers surface a stale unfinished pas
 * separately with its date.
 */
export function buildWeekStrip(input: {
  sessions: WeekStripSession[];
  todayIso: string;
}): WeekDay[] {
  const picked = pickDashboardTodaySession(input.sessions, input.todayIso);
  const monday = isoMondayOf(input.todayIso);
  const weekIsos = Array.from({ length: 7 }, (_, i) => isoPlusDays(monday, i));

  const byDate = new Map<
    string,
    {
      id: string;
      dayLabel: string | null;
      title: string;
      status: SessionStatus;
    }
  >();
  for (const s of input.sessions) {
    if (!s.scheduledFor || !weekIsos.includes(s.scheduledFor)) continue;
    const incoming = {
      id: s.id,
      dayLabel: s.dayLabel,
      title: s.title,
      status: s.status,
    };
    const existing = byDate.get(s.scheduledFor);
    byDate.set(
      s.scheduledFor,
      existing ? preferSessionForDate(existing, incoming) : incoming,
    );
  }

  const pulseIso = weekStripPulseIso(
    picked?.scheduledFor,
    input.todayIso,
    weekIsos,
  );

  return weekIsos.map((iso, i) => {
    const session = byDate.get(iso);
    return {
      dayKey: WEEK_DAY_KEYS[i],
      date: Number(iso.slice(8, 10)),
      iso,
      sessionLabel: session
        ? compressSessionLabel(session.dayLabel, session.title)
        : "",
      sessionId: session?.id ?? null,
      done: session?.status === "completed",
      today: iso === pulseIso,
      rest: !session,
    };
  });
}
