import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/env", () => ({
  SUPABASE_ENABLED: false,
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => null,
}));

import { createLog } from "./nutrition";
import { getDailyIntake } from "./nutrition-intake";
import { resetDemoNutritionStore } from "./nutrition-demo-store";
import { copenhagenIsoDate } from "./nutrition-checkin";

describe("demo nutrition logs", () => {
  beforeEach(() => {
    resetDemoNutritionStore();
  });

  it("counts an approved HQ estimate in today's intake, including carbs and fat", async () => {
    const date = copenhagenIsoDate();
    const saved = await createLog({
      memberId: "mock-munk",
      mealId: null,
      loggedForDate: date,
      loggedForSlot: null,
      status: "eaten",
      offPlan: true,
      kcal: 420,
      proteinG: 28,
      estimate: {
        source: "hq_text",
        carbsG: 36,
        fatG: 14,
        confidence: "medium",
        items: [],
        edited: false,
        kcalLow: 320,
        kcalHigh: 520,
      },
      photoPath: null,
      rating: null,
      notes: "2 æg og rugbrød",
    });
    expect(saved?.kcal).toBe(420);

    const intake = await getDailyIntake("mock-munk");
    expect(intake.consumedKcal).toBe(420);
    expect(intake.consumedProtein).toBe(28);
    expect(intake.consumedCarbs).toBe(36);
    expect(intake.consumedFat).toBe(14);
    expect(intake.offPlanKcal).toBe(420);
  });
});
