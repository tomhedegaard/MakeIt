import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  currentIsoMonday,
  getOrCreateNutritionProfile,
} from "@/lib/data/nutrition";
import { listDemoLogs } from "@/lib/data/nutrition-demo-store";
import { copenhagenIsoDate } from "@/lib/data/nutrition-checkin";
import { copenhagenIsoMonday } from "@/lib/dates/copenhagen";
import { getMemberCalorieFloor } from "@/lib/data/body";
import { resolveDailyTargets } from "@/lib/nutrition/plan-macros";

/**
 * Today's calorie + protein intake vs. target.
 *
 * Consumed = sum over today's `eaten` logs:
 *   - off-plan logs contribute their member-entered kcal / protein_g
 *     (and carbs_g / fat_g when the HQ estimate stored them)
 *   - planned logs contribute the linked nutrition_meals macros
 *
 * Target comes from this week's active plan; if no plan exists we
 * fall back to the standing nutrition_profiles target, then to the
 * same resolved daily targets the meal planner uses. Either may be
 * null — the card then shows an honest setup prompt.
 */
export type DailyIntake = {
  dateIso: string;
  consumedKcal: number;
  consumedProtein: number;
  consumedCarbs: number;
  consumedFat: number;
  targetKcal: number | null;
  targetProtein: number | null;
  /** Portion of the consumed totals that came from off-plan logs. */
  offPlanKcal: number;
  offPlanProtein: number;
  offPlanCarbs: number;
  offPlanFat: number;
};

type IntakeLog = {
  meal_id: string | null;
  off_plan: boolean | null;
  kcal: number | null;
  protein_g: number | null;
  carbs_g?: number | null;
  fat_g?: number | null;
};

function emptyIntake(dateIso: string): DailyIntake {
  return {
    dateIso,
    consumedKcal: 0,
    consumedProtein: 0,
    consumedCarbs: 0,
    consumedFat: 0,
    targetKcal: null,
    targetProtein: null,
    offPlanKcal: 0,
    offPlanProtein: 0,
    offPlanCarbs: 0,
    offPlanFat: 0,
  };
}

export async function getDailyIntake(memberId: string): Promise<DailyIntake> {
  const dateIso = copenhagenIsoDate();
  const empty = emptyIntake(dateIso);

  const supabase = await createClient();
  if (!supabase) {
    const profile = await getOrCreateNutritionProfile(memberId);
    const floor = await getMemberCalorieFloor(memberId);
    const resolved = resolveDailyTargets(profile, floor);
    const totals = sumLogs(
      listDemoLogs(memberId, dateIso, dateIso)
        .filter((log) => log.status === "eaten")
        .map((log) => ({
          meal_id: log.mealId,
          off_plan: log.offPlan,
          kcal: log.kcal,
          protein_g: log.proteinG,
          carbs_g: log.carbsG,
          fat_g: log.fatG,
        })),
    );
    return {
      ...empty,
      ...totals,
      targetKcal: resolved.kcal,
      targetProtein: resolved.proteinG,
    };
  }

  const weekStart = copenhagenIsoMonday() || currentIsoMonday();
  const { data: plan } = await supabase
    .from("nutrition_plans")
    .select("daily_kcal, daily_protein_g")
    .eq("member_id", memberId)
    .eq("week_start", weekStart)
    .is("archived_at", null)
    .maybeSingle();

  const withMacros = await supabase
    .from("nutrition_logs")
    .select("meal_id, off_plan, kcal, protein_g, carbs_g, fat_g")
    .eq("member_id", memberId)
    .eq("logged_for_date", dateIso)
    .eq("status", "eaten");

  let logs: IntakeLog[] = (withMacros.data ?? []) as IntakeLog[];
  if (withMacros.error) {
    const fallback = await supabase
      .from("nutrition_logs")
      .select("meal_id, off_plan, kcal, protein_g")
      .eq("member_id", memberId)
      .eq("logged_for_date", dateIso)
      .eq("status", "eaten");
    logs = (fallback.data ?? []) as IntakeLog[];
  }

  const totals = sumLogs(logs);
  let consumedKcal = totals.consumedKcal;
  let consumedProtein = totals.consumedProtein;
  let consumedCarbs = totals.consumedCarbs;
  let consumedFat = totals.consumedFat;
  const plannedMealIds = logs.filter((log) => !log.off_plan && log.meal_id).map((log) => log.meal_id!) ;

  if (plannedMealIds.length > 0) {
    const { data: meals } = await supabase
      .from("nutrition_meals")
      .select("id, est_kcal, est_protein_g, est_carbs_g, est_fat_g")
      .in("id", plannedMealIds);
    const macroById = new Map(
      (meals ?? []).map((m) => [m.id, m] as const),
    );
    // Walk the id list (not the meal rows) so a meal logged twice
    // counts twice — eating the same dish again is real intake.
    for (const id of plannedMealIds) {
      const meal = macroById.get(id);
      if (!meal) continue;
      consumedKcal += meal.est_kcal ?? 0;
      consumedProtein += meal.est_protein_g ?? 0;
      consumedCarbs += meal.est_carbs_g ?? 0;
      consumedFat += meal.est_fat_g ?? 0;
    }
  }

  let targetKcal = plan?.daily_kcal ?? null;
  let targetProtein = plan?.daily_protein_g ?? null;

  if (targetKcal == null || targetProtein == null) {
    const { data: profile } = await supabase
      .from("nutrition_profiles")
      .select("goal, daily_kcal_target, daily_protein_g_target")
      .eq("member_id", memberId)
      .maybeSingle();
    if (profile) {
      const floor = await getMemberCalorieFloor(memberId);
      const resolved = resolveDailyTargets(
        {
          goal: (profile.goal ?? "maintain") as
            | "cut"
            | "recomp"
            | "mass"
            | "maintain",
          dailyKcalTarget: profile.daily_kcal_target,
          dailyProteinGTarget: profile.daily_protein_g_target,
        },
        floor,
      );
      targetKcal = targetKcal ?? resolved.kcal;
      targetProtein = targetProtein ?? resolved.proteinG;
    }
  }

  return {
    dateIso,
    consumedKcal,
    consumedProtein,
    consumedCarbs,
    consumedFat,
    targetKcal,
    targetProtein,
    offPlanKcal: totals.offPlanKcal,
    offPlanProtein: totals.offPlanProtein,
    offPlanCarbs: totals.offPlanCarbs,
    offPlanFat: totals.offPlanFat,
  };
}

function sumLogs(logs: IntakeLog[]) {
  let consumedKcal = 0;
  let consumedProtein = 0;
  let consumedCarbs = 0;
  let consumedFat = 0;
  let offPlanKcal = 0;
  let offPlanProtein = 0;
  let offPlanCarbs = 0;
  let offPlanFat = 0;

  for (const log of logs) {
    if (!log.off_plan) continue;
    consumedKcal += log.kcal ?? 0;
    consumedProtein += log.protein_g ?? 0;
    consumedCarbs += log.carbs_g ?? 0;
    consumedFat += log.fat_g ?? 0;
    offPlanKcal += log.kcal ?? 0;
    offPlanProtein += log.protein_g ?? 0;
    offPlanCarbs += log.carbs_g ?? 0;
    offPlanFat += log.fat_g ?? 0;
  }

  return {
    consumedKcal,
    consumedProtein,
    consumedCarbs,
    consumedFat,
    offPlanKcal,
    offPlanProtein,
    offPlanCarbs,
    offPlanFat,
  };
}
