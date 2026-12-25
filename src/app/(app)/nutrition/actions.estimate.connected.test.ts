import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSession = vi.fn();
const identifyMeal = vi.fn();
const estimateMeal = vi.fn();
const checkLimit = vi.fn();
const recordAction = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/auth", () => ({ getSession: () => getSession() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/lib/supabase/env", () => ({
  SUPABASE_ENABLED: true,
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_ANON_KEY: "anon",
}));
vi.mock("@/lib/data/nutrition-estimate-claude", () => ({
  identifyMeal: (...args: unknown[]) => identifyMeal(...args),
  estimateMeal: (...args: unknown[]) => estimateMeal(...args),
}));
vi.mock("@/lib/data/nutrition", () => ({
  attachLogGrade: vi.fn(),
  createLog: vi.fn(),
  currentIsoMonday: vi.fn(),
  generatePlan: vi.fn(),
  getOrCreateNutritionProfile: vi.fn(),
  saveNutritionProfile: vi.fn(),
  swapMeal: vi.fn(),
}));
vi.mock("@/lib/data/nutrition-photo-claude", () => ({ gradeMealPhoto: vi.fn() }));
vi.mock("@/lib/data/nutrition-planner-claude", () => ({ generatePlanWithClaude: vi.fn() }));
vi.mock("@/lib/data/rate-limits", () => ({
  checkLimit: (...args: unknown[]) => checkLimit(...args),
  recordAction: (...args: unknown[]) => recordAction(...args),
}));
vi.mock("@/lib/data/body", () => ({ getMemberCalorieFloor: vi.fn() }));
vi.mock("@/lib/data/weight", () => ({ logWeight: vi.fn() }));
vi.mock("@/lib/nutrition/unsplash", () => ({ getMealImagesBatch: vi.fn() }));
vi.mock("@/lib/data/kcal-adjustment", () => ({ maybeApplyKcalAdjustment: vi.fn() }));
vi.mock("@/lib/data/skip-days", () => ({
  addSkipDay: vi.fn(),
  getSkipDayIndices: vi.fn(),
  removeSkipDay: vi.fn(),
}));
vi.mock("@/lib/data/training-week", () => ({ getTrainingDaysForWeek: vi.fn() }));
vi.mock("@/lib/data/nutrition-checkin", () => ({
  computeStreak: vi.fn(),
  copenhagenIsoDate: () => "2026-12-25",
  isCookingMilestone: vi.fn(),
}));

import { estimateMealAction, identifyMealAction, isMealEstimateEnabled } from "./actions";

function fd(entries: Record<string, string | File>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(entries)) form.set(k, v);
  return form;
}

describe("HQ estimate actions — connected mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue({ id: "m1", handle: "a", isCoach: false });
    checkLimit.mockResolvedValue({ allowed: true });
    recordAction.mockResolvedValue(undefined);
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.NUTRITION_ESTIMATE_ENABLED;
  });

  it("keeps the estimate off for members until the launch flag is set", async () => {
    expect(await isMealEstimateEnabled({ isCoach: false })).toBe(false);
    expect(await isMealEstimateEnabled({ isCoach: true })).toBe(true);
  });

  it("returns unavailable for a member when the feature is gated off", async () => {
    expect(await identifyMealAction(fd({ text: "2 æg" }))).toEqual({ status: "unavailable" });
    expect(identifyMeal).not.toHaveBeenCalled();
  });

  it("falls back when Claude returns null (missing key or API error)", async () => {
    getSession.mockResolvedValue({ id: "coach", handle: "c", isCoach: true });
    identifyMeal.mockResolvedValue(null);
    estimateMeal.mockResolvedValue(null);
    expect(await identifyMealAction(fd({ text: "2 æg" }))).toEqual({ status: "unavailable" });
    expect(await estimateMealAction(fd({ text: "2 æg" }))).toEqual({ status: "unavailable" });
  });

  it("rejects a photo with an unsupported type", async () => {
    getSession.mockResolvedValue({ id: "coach", handle: "c", isCoach: true });
    const photo = new File([new Uint8Array([1, 2, 3])], "meal.gif", { type: "image/gif" });
    expect(await identifyMealAction(fd({ photo }))).toEqual({ status: "unavailable" });
  });

  it("passes a structured Claude estimate through", async () => {
    getSession.mockResolvedValue({ id: "coach", handle: "c", isCoach: true });
    estimateMeal.mockResolvedValue({
      assumption: "To æg.",
      confidence: "high",
      confidenceReason: "Teksten er tydelig.",
      items: [{ name: "æg", grams: 120, kcal: 156, proteinG: 14, carbsG: 0, fatG: 10 }],
      totals: { kcal: 156, proteinG: 14, carbsG: 0, fatG: 10 },
      kcalRange: { low: 130, high: 180 },
    });
    const res = await estimateMealAction(fd({ text: "2 æg" }));
    expect(res.status).toBe("ok");
    expect(estimateMeal).toHaveBeenCalled();
  });
});
