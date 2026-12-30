import { createClient } from "@/lib/supabase/server";
import { isYouthAccount } from "@/lib/youth/account";
import { copenhagenTodayIso, isoPlusDays } from "@/lib/dates/copenhagen";
import { nextWeekStart, trainingDaysPerWeek } from "@/lib/programs/training-days";
import {
  basisAfterDeload,
  isDeloadWeek,
  progressWeek,
  ADULT_PROGRESSION,
  YOUTH_PROGRESSION,
  type PrevSession,
  type ProgressedSession,
} from "@/lib/data/program-generator";

type Supabase = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/**
 * Sessions are inserted just before their assignment row, so an earlier
 * run of the same program is told apart by age, with a little slack.
 * ponytail: time window; put assignment_id on sessions if it ever misfires.
 */
const ASSIGNMENT_SLACK_MS = 10 * 60_000;

type LoadedSession = PrevSession & { created_at: string; completed_at: string | null };

async function loadWeek(
  supabase: Supabase,
  scope: { memberId: string; programId: string; since: string },
  week: number,
): Promise<LoadedSession[]> {
  const { data } = await supabase
    .from("sessions")
    .select(
      `
      day_label, title, estimated_minutes, scheduled_for, created_at, completed_at,
      exercises:session_exercises(
        exercise_id, exercise_name, cue, position, planned,
        sets:session_sets(
          position, target_reps, target_weight, target_rpe, rest_sec,
          target_seconds, target_distance_m,
          logged_reps, logged_weight, logged_rpe, logged_at
        )
      )
    `
    )
    .eq("member_id", scope.memberId)
    .eq("program_id", scope.programId)
    .gte("created_at", scope.since)
    .eq("week", week)
    .order("scheduled_for");
  const rows = (data ?? []) as unknown as LoadedSession[];
  // Started, left and started again within the slack: only the newest run counts.
  return rows.filter((r) => !rows.some((o) => o.day_label === r.day_label && o.created_at > r.created_at));
}

/**
 * Detect when the active program's current week is over (every session
 * completed or skipped) and, if so, generate the next week. Safe to call
 * whenever a session is completed or skipped, also twice at once: only
 * the call that moves `current_week` writes the week.
 *
 * Returns the new week number when advancement happened, otherwise null.
 */
export async function maybeAdvanceWeek(
  memberId: string
): Promise<{ advancedTo: number; isDeload: boolean } | { completed: true } | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  // Active assignment + total weeks in program
  const { data: pa } = await supabase
    .from("program_assignments")
    .select(
      `
      id, program_id, current_week, started_at,
      programs:programs(weeks)
    `
    )
    .eq("member_id", memberId)
    .eq("status", "active")
    .maybeSingle();

  if (!pa) return null;

  const programs = Array.isArray(pa.programs) ? pa.programs[0] : pa.programs;
  const totalWeeks = programs?.weeks ?? 12;
  const week = pa.current_week as number;

  const scope = {
    memberId,
    programId: pa.program_id,
    since: new Date(Date.parse(pa.started_at) - ASSIGNMENT_SLACK_MS).toISOString(),
  };

  // Anything left to train this week, in this run of this program?
  const { count: open, error: openErr } = await supabase
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberId)
    .eq("program_id", pa.program_id)
    .gte("created_at", scope.since)
    .eq("week", week)
    .in("status", ["scheduled", "active"]);

  if (openErr || (open ?? 0) > 0) return null;

  // End of program — mark assignment completed, no new week.
  if (week >= totalWeeks) {
    await supabase
      .from("program_assignments")
      .update({ status: "completed", completed_at: new Date().toISOString() })
      .eq("id", pa.id);
    return { completed: true };
  }

  const nextWeek = week + 1;
  const isDeload = isDeloadWeek(nextWeek);

  // A coach may already have laid out every week: just move on to it.
  const { count: laidOut, error: laidOutErr } = await supabase
    .from("sessions")
    .select("id", { count: "exact", head: true })
    .eq("member_id", memberId)
    .eq("program_id", pa.program_id)
    .gte("created_at", scope.since)
    .eq("week", nextWeek)
    .neq("status", "skipped");
  if (laidOutErr) return null;
  if ((laidOut ?? 0) > 0) {
    return (await moveWeek(supabase, pa.id, week, nextWeek)) ? { advancedTo: nextWeek, isDeload } : null;
  }

  // The week that just ended is the basis for progression.
  const finished = await loadWeek(supabase, scope, week);
  if (finished.length === 0) return null;
  let prev: PrevSession[] = finished;
  if (isDeloadWeek(week)) {
    const before = await loadWeek(supabase, scope, week - 1);
    if (before.length > 0) prev = basisAfterDeload(before, finished);
  }

  const { data: memberRow } = await supabase
    .from("members")
    .select("weekly_frequency")
    .eq("id", memberId)
    .maybeSingle();
  const nextSessions = progressWeek(
    prev,
    isDeload,
    (await isYouthAccount(memberId)) ? YOUTH_PROGRESSION : ADULT_PROGRESSION,
    memberRow?.weekly_frequency ?? null,
  );
  // Skipped sessions have no completed_at: nothing to rest from.
  const lastTrained = finished.map((s) => s.completed_at).filter((d) => d != null).sort().at(-1);
  const startsOn = nextWeekStart(
    lastTrained ? copenhagenTodayIso(new Date(lastTrained)) : null,
    copenhagenTodayIso(),
    trainingDaysPerWeek(memberRow?.weekly_frequency, finished.length),
  );

  if (!(await moveWeek(supabase, pa.id, week, nextWeek))) return null;
  if (!(await insertWeek(supabase, { memberId, programId: pa.program_id, week: nextWeek, startsOn }, nextSessions))) {
    // Back to the finished week, so the next visit to I dag tries again.
    await moveWeek(supabase, pa.id, nextWeek, week);
    return null;
  }
  return { advancedTo: nextWeek, isDeload };
}

/** False when another call already moved the week (or the write failed). */
async function moveWeek(supabase: Supabase, assignmentId: string, from: number, to: number): Promise<boolean> {
  const { data } = await supabase
    .from("program_assignments")
    .update({ current_week: to })
    .eq("id", assignmentId)
    .eq("current_week", from)
    .select("id");
  return (data ?? []).length > 0;
}

/** The whole week or nothing: a session without exercises can't be opened. */
async function insertWeek(
  supabase: Supabase,
  scope: { memberId: string; programId: string; week: number; startsOn: string },
  sessions: ProgressedSession[],
): Promise<boolean> {
  const { data: sessionRows } = await supabase
    .from("sessions")
    .insert(
      sessions.map((s) => ({
        member_id: scope.memberId,
        program_id: scope.programId,
        week: scope.week,
        day_label: s.dayLabel,
        title: s.title,
        estimated_minutes: s.estimatedMinutes,
        status: "scheduled" as const,
        scheduled_for: isoPlusDays(scope.startsOn, s.scheduledOffsetDays),
      })),
    )
    .select("id");
  if (!sessionRows) return false;
  const undo = async () => {
    await supabase.from("sessions").delete().in("id", sessionRows.map((r) => r.id));
    return false;
  };

  const exercises = sessions.flatMap((s, i) =>
    s.exercises.map((ex, j) => ({ ex, sessionId: sessionRows[i].id, position: j + 1 })),
  );
  const { data: exerciseRows } = await supabase
    .from("session_exercises")
    .insert(
      exercises.map(({ ex, sessionId, position }) => ({
        session_id: sessionId,
        exercise_id: ex.exerciseId,
        exercise_name: ex.name,
        cue: ex.cue,
        position,
      })),
    )
    .select("id");
  if (!exerciseRows) return undo();

  const { error } = await supabase.from("session_sets").insert(
    exercises.flatMap(({ ex }, i) =>
      ex.sets.map((set, j) => ({
        session_exercise_id: exerciseRows[i].id,
        position: j + 1,
        target_reps: set.reps,
        target_weight: set.weight,
        target_rpe: set.rpe,
        target_seconds: set.seconds,
        target_distance_m: set.distanceM,
        rest_sec: set.restSec,
      })),
    ),
  );
  return error ? undo() : true;
}
