import { createClient } from "@/lib/supabase/server";
import { isYouthAccount } from "@/lib/youth/account";
import {
  basisAfterDeload,
  isDeloadWeek,
  progressWeek,
  ADULT_PROGRESSION,
  YOUTH_PROGRESSION,
  type PrevSession,
} from "@/lib/data/program-generator";

type Supabase = NonNullable<Awaited<ReturnType<typeof createClient>>>;

/**
 * Sessions are inserted just before their assignment row, so an earlier
 * run of the same program is told apart by age, with a little slack.
 * ponytail: time window; put assignment_id on sessions if it ever misfires.
 */
const ASSIGNMENT_SLACK_MS = 10 * 60_000;

async function loadWeek(
  supabase: Supabase,
  scope: { memberId: string; programId: string; since: string },
  week: number,
): Promise<PrevSession[]> {
  const { data } = await supabase
    .from("sessions")
    .select(
      `
      day_label, title, estimated_minutes, scheduled_for,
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
  return (data ?? []) as unknown as PrevSession[];
}

/**
 * Detect when the active program's current week is over (every session
 * completed or skipped) and, if so, generate the next week. Idempotent
 * and safe to call from server actions whenever a session is completed
 * or skipped.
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
    .eq("week", nextWeek);
  if (laidOutErr) return null;
  if ((laidOut ?? 0) > 0) {
    await supabase
      .from("program_assignments")
      .update({ current_week: nextWeek })
      .eq("id", pa.id);
    return { advancedTo: nextWeek, isDeload };
  }

  // The week that just ended is the basis for progression.
  let prev = await loadWeek(supabase, scope, week);
  if (prev.length === 0) return null;
  if (isDeloadWeek(week)) {
    const before = await loadWeek(supabase, scope, week - 1);
    if (before.length > 0) prev = basisAfterDeload(before, prev);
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

  // Promote the assignment first so the dashboard reflects the new week
  // even if subsequent inserts fail mid-way.
  await supabase
    .from("program_assignments")
    .update({ current_week: nextWeek })
    .eq("id", pa.id);

  // Insert next week's sessions from today, rest days by training frequency.
  for (const s of nextSessions) {
    const d = new Date();
    d.setDate(d.getDate() + s.scheduledOffsetDays);

    const { data: sessionRow } = await supabase
      .from("sessions")
      .insert({
        member_id: memberId,
        program_id: pa.program_id,
        week: nextWeek,
        day_label: s.dayLabel,
        title: s.title,
        estimated_minutes: s.estimatedMinutes,
        status: "scheduled",
        scheduled_for: d.toISOString().slice(0, 10),
      })
      .select("id")
      .single();

    if (!sessionRow) continue;

    for (let i = 0; i < s.exercises.length; i++) {
      const ex = s.exercises[i];
      const { data: exRow } = await supabase
        .from("session_exercises")
        .insert({
          session_id: sessionRow.id,
          exercise_id: ex.exerciseId,
          exercise_name: ex.name,
          cue: ex.cue,
          position: i + 1,
        })
        .select("id")
        .single();
      if (!exRow) continue;

      await supabase.from("session_sets").insert(
        ex.sets.map((set, j) => ({
          session_exercise_id: exRow.id,
          position: j + 1,
          target_reps: set.reps,
          target_weight: set.weight,
          target_rpe: set.rpe,
          target_seconds: set.seconds,
          target_distance_m: set.distanceM,
          rest_sec: set.restSec,
        }))
      );
    }
  }

  return { advancedTo: nextWeek, isDeload };
}
