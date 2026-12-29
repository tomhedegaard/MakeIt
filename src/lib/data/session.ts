import { createClient } from "@/lib/supabase/server";
import { parseExercisePhases } from "@/lib/data/exercises";
import { resolveSessionDemoAssetUrl } from "@/lib/data/session-demo-assets";
import type { ExerciseLibrary, Session, SessionStatus } from "@/lib/workout";
import type { PlannedExercise } from "@/lib/data/program-generator";
import type { MuscleGroup } from "@/lib/data/muscle-groups";

/**
 * Fetch a full session (with exercises and sets) for the active workout
 * flow. Returns null in demo mode so the page can fall back to the
 * in-memory TODAY_SESSION.
 *
 * JOIN strategy: session_exercises.exercise_id (nullable FK) →
 * exercises. When set, we hydrate `library` with cues, muscle tiers,
 * phases, and demoAssetUrl (joined URL or slug→bundled helper) so
 * SessionClient can render the mini figure / MoveKit loop + cues.
 * When null (coach typed a free-text exercise), library = null and
 * the UI falls back to the legacy single-cue display.
 */
export async function getFullSession(
  sessionId: string,
  memberId: string
): Promise<Session | null> {
  const supabase = await createClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("sessions")
    .select(
      `
      id, week, day_label, title, estimated_minutes, status, scheduled_for,
      program:programs(code, name),
      exercises:session_exercises(
        id, exercise_name, cue, position, planned,
        library:exercises(
          id, slug, primary_muscles, secondary_muscles, tertiary_muscles,
          cues, mistakes, demo_asset_url, phases
        ),
        sets:session_sets(
          id, position, target_reps, target_weight, target_rpe, rest_sec,
          target_seconds, target_distance_m,
          logged_reps, logged_weight, logged_rpe, logged_at,
          logged_seconds, logged_distance_m
        )
      )
    `
    )
    .eq("id", sessionId)
    .eq("member_id", memberId)
    .maybeSingle();

  if (error || !data) return null;

  const program = Array.isArray(data.program) ? data.program[0] : data.program;
  const exercises = (data.exercises ?? [])
    .slice()
    .sort((a, b) => a.position - b.position);

  return {
    id: data.id,
    programCode: program?.code ?? "-",
    programName: program?.name ?? "",
    week: data.week ?? 1,
    dayLabel: data.day_label ?? "",
    title: data.title,
    estimatedMinutes: data.estimated_minutes ?? 0,
    status: (data.status ?? "scheduled") as SessionStatus,
    scheduledFor: data.scheduled_for,
    exercises: exercises.map((ex) => ({
      id: ex.id,
      name: ex.exercise_name,
      cue: ex.cue ?? undefined,
      library: shapeLibrary(ex.library),
      swappedFrom: (ex.planned as unknown as PlannedExercise | null)?.exercise_name,
      sets: (ex.sets ?? [])
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((s) => ({
          id: s.id,
          targetReps: s.target_reps ?? 0,
          targetWeight: Number(s.target_weight ?? 0),
          chooseWeight: s.target_weight == null || undefined,
          targetRpe: s.target_rpe != null ? Number(s.target_rpe) : undefined,
          targetSeconds: s.target_seconds ?? undefined,
          targetDistanceM: s.target_distance_m ?? undefined,
          restSec: s.rest_sec ?? 0,
          loggedReps: s.logged_reps ?? undefined,
          loggedWeight: s.logged_weight != null ? Number(s.logged_weight) : undefined,
          loggedRpe: s.logged_rpe != null ? Number(s.logged_rpe) : undefined,
          loggedSeconds: s.logged_seconds ?? undefined,
          loggedDistanceM: s.logged_distance_m ?? undefined,
          done: s.logged_at != null,
        })),
    })),
  };
}

type LibraryRow = {
  id: string | null;
  slug: string | null;
  primary_muscles: string[] | null;
  secondary_muscles: string[] | null;
  tertiary_muscles: string[] | null;
  cues: unknown;
  mistakes: unknown;
  demo_asset_url: string | null;
  phases: unknown;
};

function shapeLibrary(
  raw: LibraryRow | LibraryRow[] | null | undefined,
): ExerciseLibrary | null {
  const row = Array.isArray(raw) ? raw[0] : raw;
  if (!row || !row.slug || !row.id) return null;
  return {
    exerciseId: row.id,
    slug: row.slug,
    cues: Array.isArray(row.cues) ? (row.cues as string[]) : [],
    mistakes: Array.isArray(row.mistakes)
      ? (row.mistakes as { title: string; body: string }[])
      : [],
    primaryMuscles: (row.primary_muscles ?? []) as MuscleGroup[],
    secondaryMuscles: (row.secondary_muscles ?? []) as MuscleGroup[],
    tertiaryMuscles: (row.tertiary_muscles ?? []) as MuscleGroup[],
    demoAssetUrl: resolveSessionDemoAssetUrl(row.demo_asset_url, row.slug),
    phases: parseExercisePhases(row.phases),
  };
}
