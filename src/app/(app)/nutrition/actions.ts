"use server";

import { revalidatePath } from "next/cache";
import { getMemberCalorieFloor } from "@/lib/data/body";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  attachLogGrade,
  createLog,
  currentIsoMonday,
  generatePlan,
  getOrCreateNutritionProfile,
  saveNutritionProfile,
  swapMeal,
  type CookingLevel,
  type Diet,
  type BudgetLevel,
  type MealSlot,
  type NutritionGoal,
} from "@/lib/data/nutrition";
import { gradeMealPhoto } from "@/lib/data/nutrition-photo-claude";
import { estimateMeal, identifyMeal, type MealAnswer, type MealInput } from "@/lib/data/nutrition-estimate-claude";
import { demoEstimateMeal, demoIdentifyMeal } from "@/lib/data/nutrition-estimate-demo";
import { ApprovedSchema, mealEstimateEnabled, type IdentifyResult, type MealEstimate } from "@/lib/data/nutrition-estimate";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import { generatePlanWithClaude } from "@/lib/data/nutrition-planner-claude";
import {
  resolveDailyTargets,
  scaleMealsToDailyTargets,
} from "@/lib/nutrition/plan-macros";
import { logWeight } from "@/lib/data/weight";
import { getMealImagesBatch } from "@/lib/nutrition/unsplash";
import { checkLimit, recordAction } from "@/lib/data/rate-limits";
import { getTrainingDaysForWeek } from "@/lib/data/training-week";
import {
  addSkipDay,
  getSkipDayIndices,
  removeSkipDay,
} from "@/lib/data/skip-days";
import {
  computeStreak,
  copenhagenIsoDate,
  isCookingMilestone,
} from "@/lib/data/nutrition-checkin";
import { randomUUID } from "crypto";

/* ---------------------------------------------------------------- *
 * Helpers
 * ---------------------------------------------------------------- */

async function requireMember() {
  const member = await getSession();
  if (!member) redirect("/login");
  return member;
}

export type LogResult = {
  /**
   * Set to the milestone day-count (3/7/14/30) when this log just
   * advanced the cooking streak across a milestone — the client
   * shows the celebration moment. Null otherwise.
   */
  streakMilestone: number | null;
};

/**
 * Detect whether an `eaten` log just crossed a cooking-streak
 * milestone. Compares the streak before vs. after the insert: only
 * a strict increase that lands on a milestone counts (so logging a
 * second meal the same day, or a skipped log, never re-fires it).
 *
 * Returns a closure pair — call before() pre-insert, then after()
 * post-insert. Both no-op (return null) outside Supabase mode.
 */
async function streakMilestoneTracker(
  memberId: string,
  loggedForDate: string,
  status: "eaten" | "skipped",
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  if (status !== "eaten" || !supabase) {
    return { after: async (): Promise<number | null> => null };
  }
  const before = await computeStreak(memberId, loggedForDate, supabase);
  return {
    after: async (): Promise<number | null> => {
      const next = await computeStreak(memberId, loggedForDate, supabase);
      return next > before && isCookingMilestone(next) ? next : null;
    },
  };
}

function parseStringList(raw: FormDataEntryValue | null): string[] {
  if (!raw) return [];
  return String(raw)
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 40);
}

function parseEnum<T extends string>(
  raw: FormDataEntryValue | null,
  allowed: readonly T[],
  fallback: T
): T {
  const v = String(raw ?? "");
  return (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function parseInt0(raw: FormDataEntryValue | null, fallback: number): number {
  const n = Number.parseInt(String(raw ?? ""), 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/* ---------------------------------------------------------------- *
 * Save preferences
 * ---------------------------------------------------------------- */

export async function savePreferencesAction(formData: FormData): Promise<void> {
  const member = await requireMember();

  const goal = parseEnum<NutritionGoal>(
    formData.get("goal"),
    ["cut", "recomp", "mass", "maintain"],
    "maintain"
  );
  const diet = parseEnum<Diet>(
    formData.get("diet"),
    ["omnivore", "pescatarian", "vegetarian", "vegan"],
    "omnivore"
  );
  const cookingLevel = parseEnum<CookingLevel>(
    formData.get("cookingLevel"),
    ["basic", "intermediate", "advanced"],
    "intermediate"
  );
  const budgetLevel = parseEnum<BudgetLevel>(
    formData.get("budgetLevel"),
    ["lean", "standard", "premium"],
    "standard"
  );

  await saveNutritionProfile(member.id, {
    goal,
    diet,
    cookingLevel,
    budgetLevel,
    mealsPerDay: Math.max(2, Math.min(6, parseInt0(formData.get("mealsPerDay"), 3))),
    householdSize: Math.max(1, Math.min(8, parseInt0(formData.get("householdSize"), 1))),
    fishPerWeek: Math.max(0, Math.min(7, parseInt0(formData.get("fishPerWeek"), 2))),
    allergies: parseStringList(formData.get("allergies")),
    dislikes: parseStringList(formData.get("dislikes")),
    preferences: parseStringList(formData.get("preferences")),
    mealPrepMode: formData.get("mealPrepMode") === "1",
  });

  revalidatePath("/nutrition");
  revalidatePath("/nutrition/preferences");
}

/* ---------------------------------------------------------------- *
 * Generate or regenerate plan for the current week
 * ---------------------------------------------------------------- */

export async function generatePlanAction(): Promise<void> {
  const member = await requireMember();

  // Rate-limit check BEFORE doing any expensive work. Limit is
  // 1/day, 3/week — enforced so users commit to a plan instead
  // of regenerate-spamming until they hit a "perfect" plan and
  // never follow it (the real cost the limit protects against).
  const limit = await checkLimit(member.id, "plan_regen");
  if (!limit.allowed) {
    redirect("/nutrition?err=quota_plan");
  }

  const profile = await getOrCreateNutritionProfile(member.id);
  const weekStart = currentIsoMonday();

  // Pull training-day flags + skip-day flags in parallel so the
  // planner has both contexts. Meal-prep mode arrives in commit 3.
  const [trainingDays, skipDayIndices, kcalFloor] = await Promise.all([
    getTrainingDaysForWeek(member.id, weekStart),
    getSkipDayIndices(member.id, weekStart),
    getMemberCalorieFloor(member.id),
  ]);

  // Try Claude first; fall back to mock generator inside generatePlan
  // when the AI hook returns null (no key, error, or invalid output).
  const aiShape = await generatePlanWithClaude({
    profile,
    weekStart,
    trainingDays,
    skipDayIndices,
    mealPrepMode: profile.mealPrepMode,
    kcalFloor,
  });

  // Persist with containment — if BOTH Claude rejection + mock fallback
  // throw (rare, usually DB-level: archive succeeded but insert hit a
  // constraint, RLS edge case, etc.), we still revalidate so the user
  // gets back to /nutrition. The empty state there has a retry CTA.
  // 500-ing the whole server action leaves the user stuck on a Next
  // error page instead.
  let succeeded = false;
  try {
    if (aiShape) {
      // Claude can return a plausible-looking week that still sits
      // ~60% under the member's targets (same failure mode as the
      // unscaled mock catalog). Re-assert profile targets and scale
      // portions before persist.
      const targets = resolveDailyTargets(profile, kcalFloor);
      await persistAiPlan(member.id, weekStart, {
        ...aiShape,
        targets,
        meals: scaleMealsToDailyTargets(aiShape.meals, targets),
      });
    } else {
      // The mock plans from the profile target; lift it to the member's own floor first.
      const floored = { ...profile, dailyKcalTarget: resolveDailyTargets(profile, kcalFloor).kcal };
      await generatePlan(member.id, weekStart, floored, {
        fallbackFromClaude: true,
      });
    }
    succeeded = true;
  } catch (err) {
    console.warn("[nutrition] plan persist failed:", err);
  }

  // Only burn quota when generation actually persisted a plan —
  // failed attempts shouldn't count against the user's budget.
  if (succeeded) {
    await recordAction(member.id, "plan_regen", {
      generator: aiShape ? "claude" : "mock",
      week_start: weekStart,
    });
  }

  revalidatePath("/nutrition");
}

/* Persist a Claude-generated plan shape. Mirrors the body of
 * generatePlan() but tags the generator as "claude" so the UI can
 * surface it. */
async function persistAiPlan(
  memberId: string,
  weekStart: string,
  shape: import("@/lib/nutrition/mock-plan").GeneratedPlanShape
): Promise<void> {
  const supabase = await createClient();
  if (!supabase) return;

  await supabase
    .from("nutrition_plans")
    .update({ archived_at: new Date().toISOString() })
    .eq("member_id", memberId)
    .eq("week_start", weekStart)
    .is("archived_at", null);

  const { data: planRow } = await supabase
    .from("nutrition_plans")
    .insert({
      member_id: memberId,
      week_start: weekStart,
      daily_kcal: shape.targets.kcal,
      daily_protein_g: shape.targets.proteinG,
      daily_carbs_g: shape.targets.carbsG,
      daily_fat_g: shape.targets.fatG,
      generator: "claude",
      generator_model: "claude-sonnet-4-6",
      notes: shape.notes,
    })
    .select("*")
    .single();

  if (!planRow) return;

  // Fetch meal images in parallel — Unsplash queries run with a
  // 2s timeout each, cache hits return instantly. Worst case +2s
  // added latency on the first plan; ~0ms thereafter as the cache
  // dominates. Failures fall through to null image_url and the
  // meal card renders its typography-only fallback.
  const images = await getMealImagesBatch(shape.meals.map((m) => m.title));

  const mealRows = shape.meals.map((m) => {
    const img = images.get(m.title);
    return {
      plan_id: planRow.id,
      day_index: m.dayIndex,
      slot: m.slot,
      kind: m.kind,
      title: m.title,
      description: m.description,
      ingredients: m.ingredients,
      steps: m.steps,
      est_kcal: m.estKcal,
      est_protein_g: m.estProteinG,
      est_carbs_g: m.estCarbsG,
      est_fat_g: m.estFatG,
      carb_density: m.carbDensity,
      prep_minutes: m.prepMinutes,
      swappable: m.swappable,
      position: m.position,
      image_url: img?.url ?? null,
      image_thumb_url: img?.thumbUrl ?? null,
      image_attribution_name: img?.attributionName ?? null,
      image_attribution_url: img?.attributionUrl ?? null,
    };
  });
  await supabase.from("nutrition_meals").insert(mealRows);
}

/* ---------------------------------------------------------------- *
 * Swap a single meal
 * ---------------------------------------------------------------- */

export async function swapMealAction(formData: FormData): Promise<void> {
  const member = await requireMember();
  const mealId = String(formData.get("mealId") ?? "");
  if (!mealId) return;

  const limit = await checkLimit(member.id, "meal_swap");
  if (!limit.allowed) {
    redirect("/nutrition?err=quota_swap");
  }

  const profile = await getOrCreateNutritionProfile(member.id);
  const result = await swapMeal(member.id, mealId, profile);

  // Quota only burns on successful swap. swapMeal returns null
  // when the meal can't be replaced (RLS / not found) — those
  // don't count against the user.
  if (result) {
    await recordAction(member.id, "meal_swap", { meal_id: mealId });
  }

  revalidatePath("/nutrition");
}

/* ---------------------------------------------------------------- *
 * Photo-log a meal
 * ---------------------------------------------------------------- */

export async function logMealAction(formData: FormData): Promise<LogResult> {
  const member = await requireMember();

  const mealId = String(formData.get("mealId") ?? "") || null;
  const loggedForDate = String(formData.get("loggedForDate") ?? "");
  const slot = String(formData.get("loggedForSlot") ?? "") as MealSlot | "";
  const rating = formData.get("rating") ? parseInt0(formData.get("rating"), 0) : null;
  const notes = String(formData.get("notes") ?? "") || null;
  const photo = formData.get("photo");

  if (!loggedForDate) return { streakMilestone: null };

  // Upload photo if present
  let photoPath: string | null = null;
  let photoBytes: Buffer | null = null;
  let photoMime: string | null = null;
  if (photo instanceof File && photo.size > 0) {
    const supabase = await createClient();
    if (supabase) {
      const ext = photo.name.split(".").pop()?.toLowerCase() ?? "jpg";
      const path = `${member.id}/${randomUUID()}.${ext}`;
      const buf = Buffer.from(await photo.arrayBuffer());
      const { error } = await supabase.storage
        .from("meal-photos")
        .upload(path, buf, {
          contentType: photo.type || "image/jpeg",
          upsert: false,
        });
      if (!error) {
        photoPath = path;
        photoBytes = buf;
        photoMime = photo.type || "image/jpeg";
      }
    }
  }

  // Photo-logged meals are always 'eaten' (createLog defaults to it).
  const tracker = await streakMilestoneTracker(
    member.id,
    loggedForDate,
    "eaten",
    await createClient(),
  );

  const log = await createLog({
    memberId: member.id,
    mealId,
    loggedForDate,
    loggedForSlot: slot ? (slot as MealSlot) : null,
    photoPath,
    rating,
    notes,
  });

  const streakMilestone = await tracker.after();

  // Background-grade the photo if we have one and a planned meal to compare to.
  if (log && photoBytes && photoMime && mealId) {
    try {
      const supabase = await createClient();
      if (supabase) {
        const { data: meal } = await supabase
          .from("nutrition_meals")
          .select("title, description, ingredients")
          .eq("id", mealId)
          .single();
        if (meal) {
          const grade = await gradeMealPhoto({
            photoBase64: photoBytes.toString("base64"),
            mimeType: photoMime,
            plannedTitle: meal.title,
            plannedIngredients: (meal.ingredients ?? []) as Array<{ name: string }>,
          });
          if (grade) await attachLogGrade(log.id, grade);
        }
      }
    } catch (err) {
      console.warn("[logMealAction] grading failed:", err);
    }
  }

  revalidatePath("/nutrition");
  revalidatePath("/dashboard");
  return { streakMilestone };
}

/* ---------------------------------------------------------------- *
 * Quick-log — daily check-in actions (no photo, no modal)
 *
 * Used by DailyCheckInCard for the "Som planlagt" / "Sprunget over"
 * buttons. Records a single nutrition_logs row with status=eaten
 * (default) or status=skipped. Idempotent on the (member, date,
 * slot) tuple isn't enforced at the DB level, so the action
 * short-circuits if a log already exists for the slot.
 * ---------------------------------------------------------------- */

export async function quickLogAction(formData: FormData): Promise<LogResult> {
  const member = await requireMember();
  const mealId = String(formData.get("mealId") ?? "") || null;
  const loggedForDate = String(formData.get("loggedForDate") ?? "");
  const slot = String(formData.get("loggedForSlot") ?? "") as MealSlot | "";
  const status = String(formData.get("status") ?? "eaten") as "eaten" | "skipped";

  if (!loggedForDate || !slot) return { streakMilestone: null };

  const supabase = await createClient();
  if (supabase) {
    const { data: existing } = await supabase
      .from("nutrition_logs")
      .select("id")
      .eq("member_id", member.id)
      .eq("logged_for_date", loggedForDate)
      .eq("logged_for_slot", slot)
      .limit(1);
    if (existing && existing.length > 0) {
      // Already logged this slot — do nothing rather than duplicate.
      return { streakMilestone: null };
    }
  }

  const tracker = await streakMilestoneTracker(
    member.id,
    loggedForDate,
    status,
    supabase,
  );

  await createLog({
    memberId: member.id,
    mealId,
    loggedForDate,
    loggedForSlot: slot as MealSlot,
    status,
    photoPath: null,
    rating: status === "eaten" ? 4 : null,
    notes: null,
  });

  const streakMilestone = await tracker.after();

  revalidatePath("/nutrition");
  revalidatePath("/dashboard");
  return { streakMilestone };
}

/* ---------------------------------------------------------------- *
 * Off-plan quick-log — the "Spiste noget andet" flow.
 *
 * Records an off-plan meal with just a calorie + protein estimate
 * and an optional label. No slot, no planned meal — the row is
 * meal_id=null, off_plan=true, status='eaten' so it counts toward
 * the cooking streak (honesty > broken streaks). Logged against
 * today (Europe/Copenhagen), computed server-side rather than
 * trusting the client.
 *
 * Invalid macros are a silent no-op — the modal validates client-
 * side, this is just the server backstop.
 * ---------------------------------------------------------------- */

export async function logOffPlanAction(formData: FormData): Promise<LogResult> {
  const member = await requireMember();

  const kcal = Number.parseInt(String(formData.get("kcal") ?? ""), 10);
  const proteinG = Number.parseInt(String(formData.get("proteinG") ?? ""), 10);
  const label = String(formData.get("label") ?? "").trim().slice(0, 200) || null;
  // "Vis ikke kalorier og vægt" (spec §S): the member logs without a kcal
  // number; the meal is stored with kcal unknown (null).
  const kcalHidden = formData.get("kcalHidden") === "1";

  // Sanity ranges mirror the migration 0033 CHECK constraints.
  const kcalOk = kcalHidden || (Number.isFinite(kcal) && kcal > 0 && kcal <= 10000);
  const proteinOk = Number.isFinite(proteinG) && proteinG >= 0 && proteinG <= 500;
  if (!kcalOk || !proteinOk) return { streakMilestone: null };

  const loggedForDate = copenhagenIsoDate();

  const tracker = await streakMilestoneTracker(
    member.id,
    loggedForDate,
    "eaten",
    await createClient(),
  );

  await createLog({
    memberId: member.id,
    mealId: null,
    loggedForDate,
    loggedForSlot: null,
    status: "eaten",
    offPlan: true,
    kcal: kcalHidden ? null : kcal,
    proteinG,
    photoPath: null,
    rating: null,
    notes: label,
  });

  const streakMilestone = await tracker.after();

  revalidatePath("/nutrition");
  revalidatePath("/dashboard");
  return { streakMilestone };
}

/* ---------------------------------------------------------------- *
 * HQ meal estimate (spec 2026-09-27 del A)
 *
 * Three actions behind the "Spiste noget andet" sheet:
 *   identifyMealAction  — is there food; what must HQ ask first?
 *   estimateMealAction  — the estimate, using the member's answers
 *   logEstimatedMealAction — saves ONLY what the member approved
 *
 * The photo is downscaled in the browser and sent with each call, so
 * nothing is stored until the member approves. Every Claude call counts
 * toward the "meal_estimate" daily cap. Any failure returns
 * "unavailable" and the sheet falls back to manual entry.
 * ---------------------------------------------------------------- */

export type EstimateFailure = { status: "limited" } | { status: "unavailable" };
export type IdentifyResponse =
  | { status: "ok"; result: IdentifyResult }
  | { status: "no_food" }
  | EstimateFailure;
export type EstimateResponse = { status: "ok"; estimate: MealEstimate } | EstimateFailure;

/**
 * Open to coaches now, to everyone once the 30-meal evaluation has
 * passed and NUTRITION_ESTIMATE_ENABLED=1 is set (spec A.2).
 */
export async function isMealEstimateEnabled(member: { isCoach?: boolean }): Promise<boolean> {
  // Demo has no evaluation gate: the sheet must be tryable without Vercel flags.
  if (!SUPABASE_ENABLED) return true;
  return mealEstimateEnabled(process.env.NUTRITION_ESTIMATE_ENABLED, member.isCoach);
}

function demoEstimateActive(): boolean {
  return !SUPABASE_ENABLED && !process.env.ANTHROPIC_API_KEY;
}

const MAX_PHOTO_BYTES = 1_500_000;

async function readMealInput(formData: FormData): Promise<MealInput | null> {
  const text = String(formData.get("text") ?? "").trim().slice(0, 500) || null;
  const photo = formData.get("photo");
  let image: MealInput["photo"] = null;
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_PHOTO_BYTES) return null;
    const type = photo.type.toLowerCase();
    const mediaType = type.includes("png") ? "image/png" : type.includes("webp") ? "image/webp" : type.includes("jpeg") || type.includes("jpg") ? "image/jpeg" : null;
    if (!mediaType) return null;
    image = { base64: Buffer.from(await photo.arrayBuffer()).toString("base64"), mediaType };
  }
  if (!image && !text) return null;
  return { photo: image, text };
}

async function claimEstimateCall(memberId: string): Promise<boolean> {
  const limit = await checkLimit(memberId, "meal_estimate");
  if (!limit.allowed) return false;
  await recordAction(memberId, "meal_estimate", {});
  return true;
}

export async function identifyMealAction(formData: FormData): Promise<IdentifyResponse> {
  const member = await requireMember();
  if (!(await isMealEstimateEnabled(member))) return { status: "unavailable" };
  const input = await readMealInput(formData);
  if (!input) return { status: "unavailable" };
  if (!(await claimEstimateCall(member.id))) return { status: "limited" };
  const result = demoEstimateActive() ? demoIdentifyMeal(input) : await identifyMeal(input);
  if (!result) return { status: "unavailable" };
  if (!result.foodVisible) return { status: "no_food" };
  return { status: "ok", result };
}

export async function estimateMealAction(formData: FormData): Promise<EstimateResponse> {
  const member = await requireMember();
  if (!(await isMealEstimateEnabled(member))) return { status: "unavailable" };
  const input = await readMealInput(formData);
  if (!input) return { status: "unavailable" };
  let answers: MealAnswer[] = [];
  try {
    const raw = JSON.parse(String(formData.get("answers") ?? "[]"));
    if (Array.isArray(raw)) {
      answers = raw
        .filter((a) => a && typeof a.prompt === "string" && typeof a.answer === "string")
        .slice(0, 3)
        .map((a) => ({ prompt: a.prompt.slice(0, 140), answer: a.answer.slice(0, 120) }));
    }
  } catch {
    answers = [];
  }
  if (!(await claimEstimateCall(member.id))) return { status: "limited" };
  const estimate = demoEstimateActive() ? demoEstimateMeal(input, answers) : await estimateMeal(input, answers);
  return estimate ? { status: "ok", estimate } : { status: "unavailable" };
}

export async function logEstimatedMealAction(formData: FormData): Promise<LogResult & { ok: boolean }> {
  const member = await requireMember();
  const parsed = ApprovedSchema.safeParse(
    (() => {
      try {
        return JSON.parse(String(formData.get("approved") ?? ""));
      } catch {
        return null;
      }
    })(),
  );
  if (!parsed.success) return { ok: false, streakMilestone: null };
  const a = parsed.data;

  // The approved photo is stored with the log, like a planned-meal photo.
  let photoPath: string | null = null;
  const photo = formData.get("photo");
  if (a.source === "hq_photo" && photo instanceof File && photo.size > 0 && photo.size <= MAX_PHOTO_BYTES) {
    const supabase = await createClient();
    if (supabase) {
      const path = `${member.id}/${randomUUID()}.jpg`;
      const { error } = await supabase.storage
        .from("meal-photos")
        .upload(path, Buffer.from(await photo.arrayBuffer()), { contentType: "image/jpeg", upsert: false });
      if (!error) photoPath = path;
    }
  }

  const loggedForDate = copenhagenIsoDate();
  const tracker = await streakMilestoneTracker(member.id, loggedForDate, "eaten", await createClient());

  const log = await createLog({
    memberId: member.id,
    mealId: null,
    loggedForDate,
    loggedForSlot: null,
    status: "eaten",
    offPlan: true,
    kcal: a.kcal,
    proteinG: a.proteinG,
    estimate: {
      source: a.source,
      carbsG: a.carbsG,
      fatG: a.fatG,
      confidence: a.confidence,
      items: a.items,
      edited: a.edited,
      kcalLow: a.kcalLow,
      kcalHigh: a.kcalHigh,
    },
    photoPath,
    rating: null,
    notes: a.label,
  });
  if (!log) return { ok: false, streakMilestone: null };

  const streakMilestone = await tracker.after();
  revalidatePath("/nutrition");
  revalidatePath("/dashboard");
  return { ok: true, streakMilestone };
}

/* ---------------------------------------------------------------- *
 * Weigh-in log — idempotent per UTC day. The trend-engine reads
 * getLatestWeight() at plan-generation time + getWeightTrend() in
 * the Sunday adjust-engine, both of which only need one value per
 * day. Letting the user log twice in one day overwrites the older
 * entry rather than rejecting — common case is "oops I typed it
 * wrong" or "I weighed myself again post-bathroom."
 * ---------------------------------------------------------------- */
export async function logWeightAction(formData: FormData): Promise<void> {
  const member = await getSession();
  if (!member) redirect("/login");

  // Accept either decimal-point or comma (Danish locale habit).
  const raw = String(formData.get("kg") ?? "").replace(",", ".").trim();
  const kg = parseFloat(raw);
  const notes = String(formData.get("notes") ?? "").slice(0, 200) || null;

  // Hard-rejects: empty, NaN, out of realistic range. Silent no-op
  // — the form validates client-side; this is a server backstop.
  if (!isFinite(kg) || kg <= 30 || kg >= 300) {
    revalidatePath("/nutrition");
    return;
  }

  // Idempotent same-day overwrite. If a log exists for today
  // (UTC), update it in place. Otherwise insert a fresh row.
  // Day boundary in UTC is "good enough" for this — trend math
  // doesn't care about timezone slack of ±2h.
  const supabase = await createClient();
  if (supabase) {
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const { data: existing } = await supabase
      .from("weight_logs")
      .select("id")
      .eq("member_id", member.id)
      .gte("logged_at", todayStart.toISOString())
      .order("logged_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing?.id) {
      await supabase
        .from("weight_logs")
        .update({ kg, notes, logged_at: new Date().toISOString() })
        .eq("id", existing.id);
    } else {
      await logWeight({ memberId: member.id, kg, notes });
    }
  } else {
    await logWeight({ memberId: member.id, kg, notes });
  }

  await recordAction(member.id, "weight_log", { kg });
  revalidatePath("/nutrition");
  revalidatePath("/nutrition/setup");
  revalidatePath("/coach/members");
}

/* ---------------------------------------------------------------- *
 * Setup-wizard completion — wraps savePreferences + logWeight +
 * initial plan generation in one atomic submit so the wizard can
 * stay a single POST. Returns the user to /nutrition where the
 * fresh plan renders.
 *
 * Validation mirrors savePreferencesAction; the only addition is
 * the bodyweight field. We deliberately don't expose every
 * preference here (allergies, dislikes, household_size, etc.) —
 * the wizard is the KISS 4-question intro, power-user edits go
 * via /nutrition/preferences afterwards.
 * ---------------------------------------------------------------- */
export async function completeSetupAction(formData: FormData): Promise<void> {
  const member = await getSession();
  if (!member) redirect("/login");

  const goal = String(formData.get("goal") ?? "maintain") as NutritionGoal;
  const diet = String(formData.get("diet") ?? "omnivore") as Diet;
  const cooking_level = String(
    formData.get("cooking_level") ?? "basic",
  ) as CookingLevel;
  const kgRaw = String(formData.get("kg") ?? "").replace(",", ".").trim();
  const kg = parseFloat(kgRaw);

  // Strict-enum guard. Anything that didn't match a known value
  // gets coerced to a safe default rather than rejected — the
  // wizard is the user's first taste, we don't want a blank
  // failure page on edge inputs.
  const safeGoal: NutritionGoal = (
    ["cut", "recomp", "maintain", "mass"] satisfies NutritionGoal[]
  ).includes(goal)
    ? goal
    : "maintain";
  const safeDiet: Diet = (
    ["omnivore", "pescatarian", "vegetarian", "vegan"] satisfies Diet[]
  ).includes(diet)
    ? diet
    : "omnivore";
  const safeCooking: CookingLevel = (
    ["basic", "intermediate", "advanced"] satisfies CookingLevel[]
  ).includes(cooking_level)
    ? cooking_level
    : "basic";

  const targets = resolveDailyTargets({
    goal: safeGoal,
    dailyKcalTarget: null,
    dailyProteinGTarget: null,
  });

  await saveNutritionProfile(member.id, {
    goal: safeGoal,
    diet: safeDiet,
    cookingLevel: safeCooking,
    dailyKcalTarget: targets.kcal,
    dailyProteinGTarget: targets.proteinG,
  });

  if (isFinite(kg) && kg > 30 && kg < 300) {
    await logWeight({ memberId: member.id, kg, notes: "setup wizard" });
  }

  // Kick off an initial plan with the just-saved preferences.
  // Mirrors generatePlanAction: Claude first, mock fallback. If
  // either path throws we DON'T want to lose the redirect — the
  // user still hits /nutrition where the empty state offers a
  // "Generér ugeplan" retry button. Logging the underlying error
  // server-side preserves diagnostic signal.
  try {
    await generatePlanAction();
  } catch (err) {
    // NEXT_REDIRECT is how Next.js implements redirect() — it
    // throws a sentinel error that the framework catches outside
    // the action. We must rethrow it; swallowing it would turn
    // generatePlanAction's internal redirect (if any) into a
    // silent no-op. Other errors (DB write, Claude validation
    // edge cases) get logged and we proceed to /nutrition.
    const e = err as { digest?: string; message?: string };
    if (e?.digest?.startsWith("NEXT_REDIRECT")) throw err;
    console.warn("[setup] generatePlanAction failed:", e?.message ?? err);
  }

  revalidatePath("/nutrition");
  redirect("/nutrition");
}

/* ---------------------------------------------------------------- *
 * Skip-day actions — let the member pre-declare a day as off-plan
 * (eat-out / travelling / fasting). Toggle: add if not present,
 * remove if present. Plan does not regenerate automatically — the
 * skip surfaces on next plan generation. To apply immediately, the
 * UI also offers a "regenerate week" CTA after toggling.
 * ---------------------------------------------------------------- */

export async function toggleSkipDayAction(formData: FormData): Promise<void> {
  const member = await requireMember();
  const date = String(formData.get("date") ?? "").trim();
  const presentRaw = String(formData.get("present") ?? "false");
  const present = presentRaw === "true" || presentRaw === "1";
  const reason = (String(formData.get("reason") ?? "").trim() || null) as string | null;

  // Date sanity — must look like ISO yyyy-mm-dd.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    revalidatePath("/nutrition");
    return;
  }

  if (present) {
    await removeSkipDay(member.id, date);
  } else {
    await addSkipDay(member.id, date, reason);
  }

  revalidatePath("/nutrition");
}
