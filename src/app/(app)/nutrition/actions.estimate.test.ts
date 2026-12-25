import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const getSession = vi.fn();
const identifyMeal = vi.fn();
const estimateMeal = vi.fn();
const createLog = vi.fn();
const checkLimit = vi.fn();
const recordAction = vi.fn();
const redirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => redirect(url) }));
vi.mock("@/lib/auth", () => ({ getSession: () => getSession() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => null }));
vi.mock("@/lib/supabase/env", () => ({
  SUPABASE_ENABLED: false,
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
}));
vi.mock("@/lib/data/nutrition-estimate-claude", () => ({
  identifyMeal: (...args: unknown[]) => identifyMeal(...args),
  estimateMeal: (...args: unknown[]) => estimateMeal(...args),
}));
vi.mock("@/lib/data/nutrition", () => ({
  attachLogGrade: vi.fn(),
  createLog: (...args: unknown[]) => createLog(...args),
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

import {
  estimateMealAction,
  identifyMealAction,
  isMealEstimateEnabled,
  logEstimatedMealAction,
} from "./actions";

const member = { id: "mock-munk", handle: "Munk", isCoach: false };

function fd(entries: Record<string, string | File>) {
  const form = new FormData();
  for (const [k, v] of Object.entries(entries)) form.set(k, v);
  return form;
}

describe("HQ estimate actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSession.mockResolvedValue(member);
    checkLimit.mockResolvedValue({ allowed: true });
    recordAction.mockResolvedValue(undefined);
    createLog.mockResolvedValue({ id: "log-1" });
    delete process.env.ANTHROPIC_API_KEY;
  });

  it("turns the estimate on in demo mode even for a non-coach", async () => {
    expect(await isMealEstimateEnabled({ isCoach: false })).toBe(true);
  });

  it("rejects unauthenticated identify calls", async () => {
    getSession.mockResolvedValue(null);
    await expect(identifyMealAction(fd({ text: "2 æg" }))).rejects.toThrow("REDIRECT:/login");
  });

  it("rejects empty input", async () => {
    expect(await identifyMealAction(new FormData())).toEqual({ status: "unavailable" });
  });

  it("returns a structured demo identify result without calling Claude", async () => {
    const res = await identifyMealAction(fd({ text: "2 æg og rugbrød" }));
    expect(res.status).toBe("ok");
    if (res.status === "ok") expect(res.result.questions).toEqual([]);
    expect(identifyMeal).not.toHaveBeenCalled();
  });

  it("returns no_food from the demo identifier", async () => {
    expect(await identifyMealAction(fd({ text: "ingen mad" }))).toEqual({ status: "no_food" });
  });

  it("returns a structured demo estimate the sheet can approve", async () => {
    const res = await estimateMealAction(fd({ text: "skyr og havregryn" }));
    expect(res.status).toBe("ok");
    if (res.status === "ok") {
      expect(res.estimate.totals.kcal).toBeGreaterThan(0);
      expect(res.estimate.items.length).toBeGreaterThan(0);
      expect(res.estimate.kcalRange.low).toBeLessThanOrEqual(res.estimate.totals.kcal);
    }
    expect(estimateMeal).not.toHaveBeenCalled();
  });

  it("falls back when the daily cap is reached", async () => {
    checkLimit.mockResolvedValue({ allowed: false });
    expect(await estimateMealAction(fd({ text: "skyr" }))).toEqual({ status: "limited" });
  });

  it("saves only an approved estimate payload", async () => {
    const bad = await logEstimatedMealAction(fd({ approved: "{}" }));
    expect(bad.ok).toBe(false);
    expect(createLog).not.toHaveBeenCalled();

    const ok = await logEstimatedMealAction(
      fd({
        approved: JSON.stringify({
          source: "hq_text",
          label: "skyr",
          kcal: 240,
          proteinG: 21,
          carbsG: 33,
          fatG: 3,
          confidence: "medium",
          kcalLow: 180,
          kcalHigh: 300,
          items: [{ name: "skyr", grams: 150, kcal: 90, proteinG: 16, carbsG: 6, fatG: 0 }],
          edited: false,
        }),
      }),
    );
    expect(ok.ok).toBe(true);
    expect(createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        memberId: "mock-munk",
        kcal: 240,
        proteinG: 21,
        offPlan: true,
        estimate: expect.objectContaining({ carbsG: 33, fatG: 3, source: "hq_text" }),
      }),
    );
  });
});
