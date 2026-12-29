/**
 * Program generator — v1 (rule-based, deterministic).
 *
 * Takes the onboarding profile (goal, experience, frequency, equipment,
 * 1RMs, injuries) and produces the first week of training. Real LLM
 * integration is a drop-in replacement: the function signature is what
 * matters.
 *
 * All weights are kg, rounded to 2.5 kg increments.
 */

import { trainingDayOffset, trainingDaysPerWeek } from "@/lib/programs/training-days";

export type GoalFocus =
  | "strength"
  | "hypertrophy"
  | "hybrid"
  | "squat_spec"
  | "bench_spec"
  | "deadlift_spec"
  | "balanced";

export const BALANCED_PROGRAM_CODE = "BAL-08";

export type ExperienceLevel = "beginner" | "intermediate" | "advanced";
export type EquipmentLevel = "full" | "home_rack" | "minimal";

export type ProfileInput = {
  goalFocus: GoalFocus;
  experienceLevel: ExperienceLevel;
  weeklyFrequency: number;
  equipmentLevel: EquipmentLevel;
  maxSquatKg?: number | null;
  maxBenchKg?: number | null;
  maxDeadliftKg?: number | null;
  maxOhpKg?: number | null;
  notesInjuries?: string | null;
};

export type GeneratedSet = {
  reps: number;
  weight: number;
  rpe: number | null;
  restSec: number;
};

export type GeneratedExercise = {
  name: string;
  cue: string;
  sets: GeneratedSet[];
};

export type GeneratedSession = {
  dayLabel: string;
  title: string;
  estimatedMinutes: number;
  /** offset in days from "today" (0 = today, 1 = tomorrow, …) */
  scheduledOffsetDays: number;
  exercises: GeneratedExercise[];
};

/* ----------------------------------------------------------------- *
 * Helpers
 * ----------------------------------------------------------------- */

function r25(n: number) {
  return Math.round(n / 2.5) * 2.5;
}

function fallbackOneRm(profile: ProfileInput, lift: "sq" | "b" | "dl" | "ohp"): number {
  // Sensible defaults if user skipped 1RM input — based on intermediate male.
  // The point is to produce a usable program, not perfection.
  const tier =
    profile.experienceLevel === "beginner"
      ? 0.7
      : profile.experienceLevel === "advanced"
        ? 1.25
        : 1.0;
  const base =
    lift === "dl" ? 140 :
    lift === "sq" ? 120 :
    lift === "b"  ? 90  :
    /* ohp */       55;
  return r25(base * tier);
}

function pick1RM(profile: ProfileInput, lift: "sq" | "b" | "dl" | "ohp"): number {
  const v =
    lift === "sq"  ? profile.maxSquatKg :
    lift === "b"   ? profile.maxBenchKg :
    lift === "dl"  ? profile.maxDeadliftKg :
    /* ohp */        profile.maxOhpKg;
  if (v && v > 0) return Number(v);
  return fallbackOneRm(profile, lift);
}

function set(reps: number, weight: number, restSec: number, rpe: number | null = null): GeneratedSet {
  return { reps, weight: r25(weight), rpe, restSec };
}

/** Rest defaults — strength is longer than hypertrophy. */
function restFor(intent: "main_strength" | "main_hyp" | "accessory" | "isolation") {
  switch (intent) {
    case "main_strength": return 180;
    case "main_hyp":      return 120;
    case "accessory":     return 90;
    case "isolation":     return 60;
  }
}

/* ----------------------------------------------------------------- *
 * Day templates
 * ----------------------------------------------------------------- */

function strengthDayA(p: ProfileInput): GeneratedSession {
  const rm = pick1RM(p, "sq");
  return {
    dayLabel: "Dag A · Squat",
    title: "Squat-fokus og bagside",
    estimatedMinutes: 65,
    scheduledOffsetDays: 0,
    exercises: [
      {
        name: "Back Squat",
        cue: "Bryst op, knæ ud, sid lavt og driv hårdt op fra hullet.",
        sets: [
          set(5, rm * 0.50, restFor("main_strength")),
          set(5, rm * 0.65, restFor("main_strength")),
          set(3, rm * 0.75, restFor("main_strength")),
          set(3, rm * 0.85, 240, 8),
          set(5, rm * 0.72, restFor("main_strength")),
          set(5, rm * 0.72, restFor("main_strength")),
          set(5, rm * 0.72, 0),
        ],
      },
      {
        name: "Romanian Deadlift",
        cue: "Hofte tilbage, knæ let bøjede, baglår på spænd hele vejen.",
        sets: [
          set(8, pick1RM(p, "dl") * 0.60, restFor("accessory")),
          set(8, pick1RM(p, "dl") * 0.60, restFor("accessory")),
          set(8, pick1RM(p, "dl") * 0.60, 0),
        ],
      },
      {
        name: "Walking Lunge",
        cue: "Lange skridt, lodret torso, push fra hælen på forreste fod.",
        sets: [
          set(10, 20, restFor("isolation")),
          set(10, 20, restFor("isolation")),
          set(10, 20, 0),
        ],
      },
      {
        name: "Hanging Knee Raise",
        cue: "Kontrolleret tempo, brug ikke momentum.",
        sets: [
          set(12, 0, restFor("isolation")),
          set(12, 0, restFor("isolation")),
          set(12, 0, 0),
        ],
      },
    ],
  };
}

function strengthDayB(p: ProfileInput): GeneratedSession {
  const rm = pick1RM(p, "b");
  return {
    dayLabel: "Dag B · Bench",
    title: "Pause-bench + horisontalt træk",
    estimatedMinutes: 55,
    scheduledOffsetDays: 1,
    exercises: [
      {
        name: "Paused Bench",
        cue: "Pause 1–2 sek med baren rørende brystet før eksplosiv pres.",
        sets: [
          set(5, rm * 0.55, restFor("main_strength")),
          set(5, rm * 0.65, restFor("main_strength")),
          set(3, rm * 0.78, restFor("main_strength")),
          set(3, rm * 0.83, 240, 8),
          set(5, rm * 0.72, restFor("main_strength")),
          set(5, rm * 0.72, restFor("main_strength")),
          set(5, rm * 0.72, 0),
        ],
      },
      {
        name: "Pull-up",
        cue: "Hænge fuld stræk, træk albuerne ned mod hofterne, bryst til bar.",
        sets: [
          set(8, 0, restFor("accessory")),
          set(8, 0, restFor("accessory")),
          set(8, 0, restFor("accessory")),
          set(8, 0, 0),
        ],
      },
      {
        name: "Push Press",
        cue: "Lille dyk i benene, ekstendér eksplosivt, lås ud over hovedet.",
        sets: [
          set(5, pick1RM(p, "ohp") * 0.65, restFor("accessory")),
          set(5, pick1RM(p, "ohp") * 0.65, restFor("accessory")),
          set(5, pick1RM(p, "ohp") * 0.65, 0),
        ],
      },
      {
        name: "Barbell Row",
        cue: "Hofte fast, ryggen flad, ro til nedre bryst.",
        sets: [
          set(10, pick1RM(p, "dl") * 0.40, restFor("isolation")),
          set(10, pick1RM(p, "dl") * 0.40, restFor("isolation")),
          set(10, pick1RM(p, "dl") * 0.40, 0),
        ],
      },
    ],
  };
}

function strengthDayC(p: ProfileInput): GeneratedSession {
  const rm = pick1RM(p, "dl");
  return {
    dayLabel: "Dag C · Deadlift",
    title: "Deadlift fokus + benstyrke",
    estimatedMinutes: 70,
    scheduledOffsetDays: 3,
    exercises: [
      {
        name: "Conventional Deadlift",
        cue: "Lats engageret, baren tæt på kroppen, tryk gulvet væk.",
        sets: [
          set(5, rm * 0.55, restFor("main_strength")),
          set(3, rm * 0.70, restFor("main_strength")),
          set(3, rm * 0.80, restFor("main_strength")),
          set(3, rm * 0.88, 240, 8),
          set(3, rm * 0.78, 0),
        ],
      },
      {
        name: "Front Squat",
        cue: "Albuer høje, torso oprejst, knæene først over tæerne.",
        sets: [
          set(5, pick1RM(p, "sq") * 0.55, restFor("accessory")),
          set(5, pick1RM(p, "sq") * 0.55, restFor("accessory")),
          set(5, pick1RM(p, "sq") * 0.55, 0),
        ],
      },
      {
        name: "Pull-up",
        cue: "Hænge fuld stræk, træk albuerne ned mod hofterne, bryst til bar.",
        sets: [
          set(8, 0, restFor("accessory")),
          set(8, 0, restFor("accessory")),
          set(8, 0, 0),
        ],
      },
      {
        name: "Hanging Knee Raise",
        cue: "Kontrolleret tempo, brug ikke momentum.",
        sets: [
          set(12, 0, restFor("isolation")),
          set(12, 0, 0),
        ],
      },
    ],
  };
}

function strengthDayD(p: ProfileInput): GeneratedSession {
  return {
    dayLabel: "Dag D · Hyper",
    title: "Volumen-blok: kvadriceps + skulder",
    estimatedMinutes: 50,
    scheduledOffsetDays: 4,
    exercises: [
      {
        name: "Front Squat",
        cue: "Albuer høje, torso oprejst, knæene først over tæerne.",
        sets: [
          set(8, pick1RM(p, "sq") * 0.55, restFor("main_hyp")),
          set(8, pick1RM(p, "sq") * 0.55, restFor("main_hyp")),
          set(8, pick1RM(p, "sq") * 0.55, restFor("main_hyp")),
          set(8, pick1RM(p, "sq") * 0.55, 0),
        ],
      },
      {
        name: "Push Press",
        cue: "Lille dyk i benene, ekstendér eksplosivt, lås ud over hovedet.",
        sets: [
          set(8, pick1RM(p, "ohp") * 0.55, restFor("accessory")),
          set(8, pick1RM(p, "ohp") * 0.55, restFor("accessory")),
          set(8, pick1RM(p, "ohp") * 0.55, restFor("accessory")),
          set(8, pick1RM(p, "ohp") * 0.55, 0),
        ],
      },
      {
        name: "Barbell Row",
        cue: "Hofte fast, ryggen flad, ro til nedre bryst.",
        sets: [
          set(10, pick1RM(p, "dl") * 0.40, restFor("accessory")),
          set(10, pick1RM(p, "dl") * 0.40, restFor("accessory")),
          set(10, pick1RM(p, "dl") * 0.40, 0),
        ],
      },
      {
        name: "Hanging Knee Raise",
        cue: "Kontrolleret tempo, brug ikke momentum.",
        sets: [
          set(12, 0, restFor("isolation")),
          set(12, 0, 0),
        ],
      },
    ],
  };
}

/* ----------------------------------------------------------------- *
 * Hypertrophy variant — lighter weights, more reps
 * ----------------------------------------------------------------- */

function hypertrophyShift(s: GeneratedSet): GeneratedSet {
  // 8-12 reps at ~60-70%, slightly shorter rest
  const reps = Math.max(8, Math.min(12, s.reps + 4));
  const weight = r25(s.weight * 0.85);
  return { reps, weight, rpe: null, restSec: Math.min(s.restSec, 120) };
}

function asHypertrophy(session: GeneratedSession): GeneratedSession {
  return {
    ...session,
    title: session.title.replace("fokus", "volumen"),
    exercises: session.exercises.map((e) => ({
      ...e,
      sets: e.sets.map(hypertrophyShift),
    })),
  };
}

/* ----------------------------------------------------------------- *
 * Public API
 * ----------------------------------------------------------------- */

/**
 * Catalog program chosen from onboarding goal. Same mapping as
 * `generateRuleBased` / the Claude prompt — used by DONE to resolve
 * the blueprint without synthesizing week-1 rows (or calling Claude).
 */
export function catalogProgramForProfile(goalFocus: GoalFocus): {
  programCode: string;
  programName: string;
} {
  if (goalFocus === "hypertrophy") {
    return { programCode: "HYP-08", programName: "Build Phase" };
  }
  if (goalFocus === "deadlift_spec") {
    return { programCode: "DL-06", programName: "Deadlift Specialization" };
  }
  // Checked in prod 2026-11-01: PWR-10 is published, adult, 4 days.
  if (goalFocus === "hybrid") {
    return { programCode: "PWR-10", programName: "Powerbuilding" };
  }
  // Draft until a trainer has approved it; onboarding hides the goal till then.
  if (goalFocus === "balanced") {
    return { programCode: BALANCED_PROGRAM_CODE, programName: "Balanceret sundhed" };
  }
  return { programCode: "STR-12", programName: "PR-Block" };
}

/**
 * Public API — async dispatcher. When ANTHROPIC_API_KEY is set, we try
 * Claude (Sonnet 4.6) first; on any failure we silently fall back to
 * the rule-based generator. Both paths return the same shape.
 */
export async function generateProgram(profile: ProfileInput): Promise<{
  programCode: string;
  programName: string;
  sessions: GeneratedSession[];
}> {
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const { generateWithClaude } = await import("./program-generator-claude");
      const ai = await generateWithClaude(profile);
      if (ai) return ai;
    } catch (err) {
      console.warn("[generator] Claude path failed, using rule-based:", err);
    }
  }
  return generateRuleBased(profile);
}

/**
 * Rule-based generator (deterministic). Always available as fallback.
 */
export function generateRuleBased(profile: ProfileInput): {
  programCode: string;
  programName: string;
  sessions: GeneratedSession[];
} {
  const days =
    profile.weeklyFrequency >= 4
      ? [strengthDayA, strengthDayB, strengthDayC, strengthDayD]
      : [strengthDayA, strengthDayB, strengthDayC];

  let sessions = days.map((d, i) => {
    const s = d(profile);
    return { ...s, scheduledOffsetDays: i === 3 ? 4 : i === 2 ? 3 : i };
  });

  if (profile.goalFocus === "hypertrophy") {
    sessions = sessions.map(asHypertrophy);
  } else if (profile.goalFocus === "deadlift_spec") {
    // Promote DL day to first slot, add a second pull day
    const dl = sessions.find((s) => s.dayLabel.includes("Deadlift")) ?? strengthDayC(profile);
    const others = sessions.filter((s) => !s.dayLabel.includes("Deadlift"));
    sessions = [
      { ...dl, scheduledOffsetDays: 0 },
      ...others.slice(0, 2).map((s, i) => ({ ...s, scheduledOffsetDays: i + 1 })),
      { ...dl, dayLabel: "Dag D · Pull volumen", title: "Dødløft-teknik og støtte-træk", scheduledOffsetDays: 4 },
    ];
  }

  // Beginner: cap top sets to RPE 7 by reducing intensity 5%
  if (profile.experienceLevel === "beginner") {
    sessions = sessions.map((s) => ({
      ...s,
      exercises: s.exercises.map((e) => ({
        ...e,
        sets: e.sets.map((st) => ({
          ...st,
          weight: r25(st.weight * 0.95),
          rpe: st.rpe ? Math.max(6, st.rpe - 1) : st.rpe,
        })),
      })),
    }));
  }

  return {
    ...catalogProgramForProfile(profile.goalFocus),
    sessions,
  };
}

/* ----------------------------------------------------------------- *
 * Week progression
 * ----------------------------------------------------------------- */

export type PrevSet = {
  position: number;
  target_reps: number | null;
  /** null = the member picks the weight ("vælg selv"). */
  target_weight: number | string | null;
  target_rpe: number | string | null;
  target_seconds?: number | null;
  target_distance_m?: number | null;
  rest_sec: number | null;
  logged_reps: number | null;
  logged_weight: number | string | null;
  logged_rpe: number | string | null;
  logged_at: string | null;
};

/**
 * What the program had planned before a "kun i dag" swap
 * (session_exercises.planned). Next week is built from this.
 */
export type PlannedExercise = {
  exercise_id: string | null;
  exercise_name: string;
  cue: string | null;
  /** Target weights by set position. */
  weights: { position: number; weight: number | null }[];
};

export type PrevExercise = {
  exercise_id?: string | null;
  exercise_name: string;
  cue: string | null;
  position: number;
  planned?: PlannedExercise | null;
  sets: PrevSet[];
};

export type PrevSession = {
  day_label: string | null;
  title: string;
  estimated_minutes: number | null;
  exercises: PrevExercise[];
};

export type ProgressedSet = {
  reps: number | null;
  /** null = the member picks the weight. */
  weight: number | null;
  rpe: number | null;
  seconds: number | null;
  distanceM: number | null;
  restSec: number;
};

export type ProgressedSession = Omit<GeneratedSession, "exercises"> & {
  exercises: {
    exerciseId: string | null;
    name: string;
    cue: string;
    sets: ProgressedSet[];
  }[];
};

/** Progressive overload rules — week N+1 from week N. */
/**
 * Progression policy. Adults hold the weight when the logged set was
 * above RPE 8.5. MakeIt Ung holds earlier, above RPE 7.5, so a young
 * member keeps two or three reps in reserve and only ever builds on
 * their own logged sets (spec 2026-09-27-makeit-ung afsnit 3).
 */
export type ProgressionPolicy = { holdAboveRpe: number };
export const ADULT_PROGRESSION: ProgressionPolicy = { holdAboveRpe: 8.5 };
export const YOUTH_PROGRESSION: ProgressionPolicy = { holdAboveRpe: 7.5 };

function progressSet(
  prev: PrevSet,
  isDeload: boolean,
  policy: ProgressionPolicy = ADULT_PROGRESSION,
): ProgressedSet {
  const base = {
    reps: prev.target_reps ?? null,
    seconds: prev.target_seconds ?? null,
    distanceM: prev.target_distance_m ?? null,
    restSec: prev.rest_sec ?? 0,
  };
  const targetRpe = prev.target_rpe != null ? Number(prev.target_rpe) : null;
  const targetW = prev.target_weight != null ? Number(prev.target_weight) : null;
  const logged = prev.logged_at != null;
  // 0 kg logged on a "vælg selv" set means the weight was never entered.
  const loggedW =
    logged && prev.logged_weight != null && (targetW != null || Number(prev.logged_weight) > 0)
      ? Number(prev.logged_weight)
      : null;
  const loggedRpe = logged && prev.logged_rpe != null ? Number(prev.logged_rpe) : null;

  if (isDeload) {
    const from = targetW ?? loggedW;
    return { ...base, weight: from == null ? null : r25(from * 0.7), rpe: null };
  }

  const baseW = loggedW ?? targetW;
  // Never picked a weight: keep asking instead of prescribing 0 kg.
  if (baseW == null) return { ...base, weight: null, rpe: targetRpe };
  // Bodyweight stays bodyweight (we'd need a reps-progression rule instead)
  if (baseW <= 0) return { ...base, weight: 0, rpe: targetRpe };

  // Not done, or logged above the policy's RPE: hold the weight.
  const hold = !logged || (loggedRpe != null && loggedRpe > policy.holdAboveRpe);
  return { ...base, weight: r25(hold ? baseW : baseW * 1.025), rpe: targetRpe };
}

/** Undo a "kun i dag" swap: the original lift, not trained this week. */
function restorePlanned(ex: PrevExercise): PrevExercise {
  const planned = ex.planned;
  if (!planned) return ex;
  return {
    ...ex,
    exercise_id: planned.exercise_id,
    exercise_name: planned.exercise_name,
    cue: planned.cue,
    planned: null,
    sets: ex.sets.map((s) => ({
      ...s,
      target_weight: planned.weights.find((w) => w.position === s.position)?.weight ?? null,
      logged_at: null,
    })),
  };
}

export function progressWeek(
  prev: PrevSession[],
  isDeload: boolean,
  policy: ProgressionPolicy = ADULT_PROGRESSION,
  /** Member's training days a week; defaults to the week's session count. */
  weeklyFrequency?: number | null,
): ProgressedSession[] {
  const perWeek = trainingDaysPerWeek(weeklyFrequency, prev.length);
  return prev.map((s, idx) => ({
    dayLabel: s.day_label ?? `Dag ${idx + 1}`,
    title: isDeload ? `${s.title} · DELOAD` : s.title,
    estimatedMinutes: s.estimated_minutes ?? 60,
    scheduledOffsetDays: trainingDayOffset(idx, perWeek),
    exercises: s.exercises
      .slice()
      .sort((a, b) => a.position - b.position)
      .map(restorePlanned)
      .map((ex) => ({
        exerciseId: ex.exercise_id ?? null,
        name: ex.exercise_name,
        cue: ex.cue ?? "",
        sets: ex.sets
          .slice()
          .sort((a, b) => a.position - b.position)
          .map((st) => progressSet(st, isDeload, policy)),
      })),
  }));
}

/**
 * The week after a deload builds on the week before it: the deload's own
 * weights are 70 % and its RPE targets are gone. A lift the member swapped
 * for good during the deload still carries over, with a weight to pick.
 */
export function basisAfterDeload(before: PrevSession[], deload: PrevSession[]): PrevSession[] {
  return before.map((s) => {
    const later = deload.find((d) => d.day_label === s.day_label);
    if (!later) return s;
    const old = s.exercises.map(restorePlanned);
    // The deload decides which lifts there are: a coach may have removed or
    // added one. Same place only means a swap while the count is unchanged.
    const samePlaces = old.length === later.exercises.length;
    return {
      ...s,
      exercises: later.exercises.map(restorePlanned).map((now) => {
        const there = old.find((e) => e.position === now.position);
        if (there?.exercise_name === now.exercise_name) return there;
        const moved = old.find((e) => e.exercise_name === now.exercise_name);
        if (moved) return { ...moved, position: now.position };
        const sets = (samePlaces && there ? there : now).sets;
        return { ...now, sets: sets.map((set) => ({ ...set, target_weight: null, logged_at: null })) };
      }),
    };
  });
}

/** Returns true when this week index is a deload (every 4th). */
export function isDeloadWeek(weekNumber: number): boolean {
  return weekNumber > 0 && weekNumber % 4 === 0;
}
