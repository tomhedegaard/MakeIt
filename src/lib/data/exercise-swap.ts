/**
 * Server side of "Skift øvelse" (spec 2026-12-29-balanced-health, afsnit 3).
 * The rules live in lib/exercise/alternatives; this file reads and writes.
 * Everything runs on the member's own client, so RLS applies, and the row
 * is checked against the signed-in member as well.
 */
import "server-only";
import { createClient } from "@/lib/supabase/server";
import { TODAY_SESSION, type ExerciseLibrary } from "@/lib/workout";
import { getExerciseBySlug, listPublishedExercises, type Exercise } from "@/lib/data/exercises";
import { MOCK_EXERCISES } from "@/lib/data/exercise-mocks";
import { libraryFromExercise } from "@/lib/data/session-library";
import type { PlannedExercise } from "@/lib/data/program-generator";
import { curatedFor, rankAlternatives, weightAfterSwap } from "@/lib/exercise/alternatives";
import { isYouthAccount } from "@/lib/youth/account";

export type SwapOption = {
  slug: string;
  name: string;
  equipment: string | null;
  demoAssetUrl: string | null;
  /** Heaviest set the last time the member did this exercise. */
  last: { weight: number; reps: number } | null;
  /** The exercise the program had planned, offered as the way back. */
  original: boolean;
};

export type SwapScope = "today" | "program";

/** What the session page shows straight after a swap. */
export type SwapResult = {
  name: string;
  library: ExerciseLibrary;
  /** Target weight per set id; null = the member picks. */
  weights: Record<string, number | null>;
  /** Set while the exercise only stands in for today. */
  swappedFrom: string | null;
};

type Supabase = NonNullable<Awaited<ReturnType<typeof createClient>>>;

async function loadRow(supabase: Supabase, sessionExerciseId: string) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || (await isYouthAccount(user.id))) return null;

  const { data } = await supabase
    .from("session_exercises")
    .select(
      `
      id, exercise_id, exercise_name, cue, position, planned,
      exercise:exercises(slug),
      session:sessions!inner(id, member_id, program_id, week, day_label, status),
      sets:session_sets(id, position, target_weight, logged_at)
    `,
    )
    .eq("id", sessionExerciseId)
    .eq("session.member_id", user.id)
    .maybeSingle();
  if (!data?.exercise_id) return null;

  const session = Array.isArray(data.session) ? data.session[0] : data.session;
  const exercise = Array.isArray(data.exercise) ? data.exercise[0] : data.exercise;
  if (!session || !exercise?.slug) return null;
  if (session.status !== "scheduled" && session.status !== "active") return null;
  // Halfway through an exercise the sets belong to that exercise.
  if (data.sets.some((s) => s.logged_at != null)) return null;

  return {
    ...data,
    memberId: user.id,
    exerciseId: data.exercise_id,
    slug: exercise.slug,
    session,
    planned: data.planned as unknown as PlannedExercise | null,
  };
}

/** The exercise alternatives are for: the planned one, also after a swap for today. */
async function baseExercise(supabase: Supabase, row: NonNullable<Awaited<ReturnType<typeof loadRow>>>) {
  if (!row.planned?.exercise_id) return getExerciseBySlug(row.slug);
  const { data } = await supabase.from("exercises").select("slug").eq("id", row.planned.exercise_id).maybeSingle();
  return data?.slug ? getExerciseBySlug(data.slug) : null;
}

async function alternativesTo(base: Exercise): Promise<Exercise[]> {
  const curated = curatedFor(base.slug);
  if (curated.length === 0 && !base.pattern) return [];
  // ponytail: a fixed list reads the published library (~600 rows) and picks
  // from it; add a slug filter to listPublishedExercises if it gets slow.
  return rankAlternatives(base, await listPublishedExercises(curated.length > 0 ? {} : { pattern: base.pattern ?? undefined }));
}

async function lastLifts(supabase: Supabase, memberId: string, exerciseIds: string[]) {
  const last = new Map<string, { at: string; weight: number; reps: number }>();
  const { data } = await supabase
    .from("session_exercises")
    .select("exercise_id, session:sessions!inner(member_id), sets:session_sets(logged_weight, logged_reps, logged_at)")
    .in("exercise_id", exerciseIds)
    .eq("session.member_id", memberId);
  for (const row of data ?? []) {
    const done = row.sets.filter((s) => s.logged_at != null && Number(s.logged_weight) > 0);
    if (!row.exercise_id || done.length === 0) continue;
    const top = done.reduce((a, b) => (Number(b.logged_weight) > Number(a.logged_weight) ? b : a));
    const at = String(top.logged_at);
    if (at > (last.get(row.exercise_id)?.at ?? "")) {
      last.set(row.exercise_id, { at, weight: Number(top.logged_weight), reps: top.logged_reps ?? 0 });
    }
  }
  return last;
}

function toOption(ex: Exercise, last: SwapOption["last"], original = false): SwapOption {
  return {
    slug: ex.slug,
    name: ex.name,
    equipment: ex.equipment,
    demoAssetUrl: libraryFromExercise(ex).demoAssetUrl,
    last,
    original,
  };
}

/** Null when the exercise can't be swapped (logged, done, free text, MakeIt Ung). */
export async function listSwapOptions(sessionExerciseId: string): Promise<SwapOption[] | null> {
  const supabase = await createClient();
  if (!supabase) {
    const base = demoExercise(sessionExerciseId);
    return base ? (await alternativesTo(base)).map((e) => toOption(e, null)) : null;
  }
  const row = await loadRow(supabase, sessionExerciseId);
  if (!row) return null;
  const base = await baseExercise(supabase, row);
  if (!base) return null;

  const others = (await alternativesTo(base)).filter((e) => e.id !== row.exerciseId);
  const all = row.planned ? [base, ...others] : others;
  if (all.length === 0) return [];
  const last = await lastLifts(supabase, row.memberId, all.map((e) => e.id));
  return all.map((e) => {
    const l = last.get(e.id);
    return toOption(e, l ? { weight: l.weight, reps: l.reps } : null, e.id === base.id);
  });
}

export async function swapExercise(input: {
  sessionExerciseId: string;
  slug: string;
  scope: SwapScope;
}): Promise<SwapResult | null> {
  const supabase = await createClient();
  if (!supabase) {
    const from = demoExercise(input.sessionExerciseId);
    const to = from && (await alternativesTo(from)).find((e) => e.slug === input.slug);
    if (!from || !to) return null;
    const sets = TODAY_SESSION.exercises.find((e) => e.id === input.sessionExerciseId)?.sets ?? [];
    return {
      name: to.name,
      library: libraryFromExercise(to),
      weights: Object.fromEntries(sets.map((s) => [s.id, weightAfterSwap(to.equipment)])),
      swappedFrom: input.scope === "today" ? from.name : null,
    };
  }

  const row = await loadRow(supabase, input.sessionExerciseId);
  if (!row) return null;
  const base = await baseExercise(supabase, row);
  if (!base) return null;

  const back = row.planned && base.slug === input.slug ? row.planned : null;
  // Only what the member was offered: the browser does not decide what
  // counts as a safe stand-in.
  const to = back ? base : (await alternativesTo(base)).find((e) => e.slug === input.slug);
  if (!to) return null;

  const weightAt = (position: number) =>
    back ? (back.weights.find((w) => w.position === position)?.weight ?? null) : weightAfterSwap(to.equipment);
  const planned: PlannedExercise | null =
    input.scope === "today" && !back
      ? (row.planned ?? {
          exercise_id: row.exercise_id,
          exercise_name: row.exercise_name,
          cue: row.cue,
          weights: row.sets.map((s) => ({
            position: s.position,
            weight: s.target_weight == null ? null : Number(s.target_weight),
          })),
        })
      : null;

  // Weights first: if the second write fails the member is asked to pick a
  // weight, and never sees the old lift's kilos on the new exercise.
  const weights: Record<string, number | null> = {};
  for (const s of row.sets) {
    weights[s.id] = weightAt(s.position);
    const { error } = await supabase
      .from("session_sets")
      .update({ target_weight: weights[s.id] })
      .eq("id", s.id)
      .is("logged_at", null);
    if (error) return null;
  }
  const next = {
    exercise_id: to.id,
    exercise_name: back?.exercise_name ?? to.name,
    cue: back?.cue ?? to.cues[0] ?? null,
  };
  const { error } = await supabase
    .from("session_exercises")
    .update({ ...next, planned })
    .eq("id", row.id);
  if (error) return null;

  if (input.scope === "program" && !back) {
    await swapInComingWeeks(supabase, row, base.id, next, weightAfterSwap(to.equipment));
  }

  return {
    name: next.exercise_name,
    library: libraryFromExercise(to),
    weights,
    swappedFrom: planned?.exercise_name ?? null,
  };
}

/**
 * Next week is normally built from this one and picks the swap up by
 * itself. Weeks a coach has already laid out have to be changed here.
 */
async function swapInComingWeeks(
  supabase: Supabase,
  row: NonNullable<Awaited<ReturnType<typeof loadRow>>>,
  fromId: string,
  next: { exercise_id: string; exercise_name: string; cue: string | null },
  weight: number | null,
) {
  const { program_id, week, day_label } = row.session;
  if (!program_id || week == null || !day_label) return;
  const { data } = await supabase
    .from("session_exercises")
    .select("id, session:sessions!inner(member_id, program_id, week, day_label, status)")
    .eq("exercise_id", fromId)
    .eq("position", row.position)
    .eq("session.member_id", row.memberId)
    .eq("session.program_id", program_id)
    .eq("session.day_label", day_label)
    .eq("session.status", "scheduled")
    .gt("session.week", week);
  const ids = (data ?? []).map((r) => r.id);
  if (ids.length === 0) return;
  const { error } = await supabase
    .from("session_sets")
    .update({ target_weight: weight })
    .in("session_exercise_id", ids);
  if (error) {
    console.error("[swap] coming weeks:", error.message);
    return;
  }
  await supabase.from("session_exercises").update({ ...next, planned: null }).in("id", ids);
}

function demoExercise(sessionExerciseId: string): Exercise | null {
  const name = TODAY_SESSION.exercises.find((e) => e.id === sessionExerciseId)?.name.toLowerCase();
  return MOCK_EXERCISES.find((e) => e.name.toLowerCase() === name) ?? null;
}
