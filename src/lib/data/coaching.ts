import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  copenhagenIsoMonday,
  copenhagenTodayIso,
  isoPlusDays,
} from "@/lib/dates/copenhagen";
import {
  buildWeekStrip,
  WEEK_DAY_KEYS,
  type WeekDay,
  type WeekStripSession,
} from "@/lib/dashboard/week-strip";
import { excludeSyntheticPrograms } from "@/lib/programs/synthetic";
import { memberAudience } from "@/lib/youth/account";

export { WEEK_DAY_KEYS };
export type { WeekDay, WeekDayKey } from "@/lib/dashboard/week-strip";

/**
 * Data fetchers for /coaching (the Træn page). Mirrors the
 * dashboard's null-on-no-supabase contract — callers fall back to
 * a mock shape when the database isn't connected.
 */

/* ================================================================ *
 * Week strip — Mon..Sun for the current ISO week
 * ================================================================ */

export async function getWeekStrip(memberId: string): Promise<WeekDay[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const today = copenhagenTodayIso();
  const monday = copenhagenIsoMonday();
  const sunday = isoPlusDays(monday, 6);
  // Current Copenhagen week only. A leftover from September must not
  // pull the strip back to Man 07. Stale unfinished sessions are
  // fetched separately and labelled with their date.
  const { data: sessions } = await supabase
    .from("sessions")
    .select("id, day_label, title, scheduled_for, status")
    .eq("member_id", memberId)
    .gte("scheduled_for", monday)
    .lte("scheduled_for", sunday)
    .order("scheduled_for", { ascending: true });

  return buildWeekStrip({
    todayIso: today,
    sessions: (sessions ?? []).map((s) => ({
      id: s.id as string,
      status: (s.status ?? "scheduled") as WeekStripSession["status"],
      scheduledFor: s.scheduled_for as string,
      dayLabel: s.day_label as string | null,
      title: s.title as string,
    })),
  });
}

/**
 * Mock-mode equivalent. Always Mon=04 ... Sun=10 like the static
 * markup that used to live in the page, with today=Tuesday so the
 * unconnected demo still looks "live".
 */
/**
 * Demo rotation, anchored on today: the demo's Today card is always
 * Dag A · Squat, so today is Squat and the rest of the rotation runs
 * forward from it (and wraps backwards over the earlier, done days).
 * Exercise proper names stay English; rest days are "" so the page
 * renders Coaching.week.rest in the locale.
 */
export const DEMO_ROTATION = ["Squat", "Push", "Pull", "Deadlift", "Hyper", "", ""] as const;

export function mockWeekStrip(now: Date = new Date()): WeekDay[] {
  const monday = copenhagenIsoMonday(now);
  const today = copenhagenTodayIso(now);
  const todayIdx = WEEK_DAY_KEYS.findIndex((_, i) => isoPlusDays(monday, i) === today);
  return WEEK_DAY_KEYS.map((dayKey, i) => {
    const iso = isoPlusDays(monday, i);
    const label = DEMO_ROTATION[(i - todayIdx + 7) % 7];
    return {
      dayKey,
      date: Number(iso.slice(8, 10)),
      iso,
      sessionLabel: label,
      sessionId: null,
      done: i < todayIdx && label !== "",
      today: i === todayIdx,
      rest: label === "",
    };
  });
}

/**
 * Honest calendar week — real dates, no invented Squat/Push sessions.
 * Used when connected mode has no week fetch (should be rare).
 */
export function emptyWeekStrip(): WeekDay[] {
  return buildWeekStrip({
    sessions: [],
    todayIso: copenhagenTodayIso(),
  });
}

/* ================================================================ *
 * Active program (the assignment + program join)
 * ================================================================ */

export type ActiveProgram = {
  assignmentId: string;
  programId: string;
  code: string;
  name: string;
  type: string;
  weeks: number;
  level: string | null;
  description: string | null;
  currentWeek: number;
  coachName: string | null;
};

type ProgramRow = {
  id: string;
  code: string;
  name: string;
  type: string;
  description: string | null;
  weeks: number;
  level: string | null;
  coach: { handle: string | null; tier: string | null } | null
       | { handle: string | null; tier: string | null }[];
};

export async function getActiveProgram(
  memberId: string
): Promise<ActiveProgram | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("program_assignments")
    .select(
      `
      id, current_week, program_id,
      program:programs(id, code, name, type, description, weeks, level,
        coach:members(handle, tier))
    `
    )
    .eq("member_id", memberId)
    .eq("status", "active")
    .maybeSingle();

  if (!data) return null;

  const program = unwrapOne(data.program) as ProgramRow | null;
  if (!program) return null;
  const coach = unwrapOne(program.coach);

  return {
    assignmentId: data.id,
    programId: program.id,
    code: program.code,
    name: program.name,
    type: program.type,
    weeks: program.weeks,
    level: program.level,
    description: program.description,
    currentWeek: data.current_week ?? 1,
    coachName: coach?.handle ? `@${coach.handle}` : null,
  };
}

/* ================================================================ *
 * Programs library — published programs + per-member active flag
 * ================================================================ */

export type ProgramListing = {
  id: string;
  code: string;
  name: string;
  type: string;
  weeks: number;
  level: string | null;
  description: string | null;
  coachName: string | null;
  active: boolean;
  currentWeek: number | null;
  /** Blueprint day count — 0 means Start Program must stay disabled. */
  dayCount: number;
};

export async function getProgramLibrary(
  memberId: string
): Promise<ProgramListing[] | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  // Pull library + active assignment in parallel.
  const [{ data: programs }, { data: assignment }] = await Promise.all([
    supabase
      .from("programs")
      .select(
        `id, code, name, type, description, weeks, level,
         coach:members(handle, tier),
         days:program_days(id)`
      )
      .eq("is_published", true)
      // Only the member's own catalogue (0064): adult or MakeIt Ung.
      .eq("audience", await memberAudience(memberId))
      .order("name", { ascending: true }),
    supabase
      .from("program_assignments")
      .select("program_id, current_week")
      .eq("member_id", memberId)
      .eq("status", "active")
      .maybeSingle(),
  ]);

  if (!programs) return [];
  const activeProgramId = assignment?.program_id ?? null;
  const activeWeek = assignment?.current_week ?? null;

  // Seeded adaptive-demo rows stay out of the member library even if
  // an older seed left them published (default is_published=true).
  return excludeSyntheticPrograms(programs).map((p): ProgramListing => {
    const coach = unwrapOne(p.coach);
    const row = p as typeof p & { days?: { id: string }[] | null };
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      type: p.type,
      weeks: p.weeks,
      level: p.level,
      description: p.description,
      coachName: coach?.handle ? `@${coach.handle}` : null,
      active: p.id === activeProgramId,
      currentWeek: p.id === activeProgramId ? activeWeek : null,
      dayCount: (row.days ?? []).length,
    };
  });
}

/* ================================================================ *
 * Session streak — consecutive completed scheduled sessions ending
 * with the most recent past session. Skipped breaks the streak;
 * an overdue scheduled (past date, still status='scheduled') also
 * breaks it. Future scheduled sessions are ignored.
 * ================================================================ */

export async function getSessionStreak(memberId: string): Promise<number> {
  const supabase = await createClient();
  if (!supabase) return 0;

  const today = copenhagenTodayIso();
  const { data } = await supabase
    .from("sessions")
    .select("status, scheduled_for")
    .eq("member_id", memberId)
    .lte("scheduled_for", today)
    .order("scheduled_for", { ascending: false })
    .limit(60);

  if (!data) return 0;

  let streak = 0;
  for (const s of data) {
    if (s.status === "completed") {
      streak += 1;
    } else {
      // Anything else (skipped, or scheduled-but-past = missed) breaks.
      break;
    }
  }
  return streak;
}

/* ================================================================ *
 * Helpers
 * ================================================================ */

function unwrapOne<T>(v: T | T[] | null | undefined): T | null {
  if (!v) return null;
  return Array.isArray(v) ? v[0] ?? null : v;
}
