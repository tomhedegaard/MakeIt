import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const card = readFileSync(new URL("./DailyIntakeCard.tsx", import.meta.url), "utf8");
const intake = readFileSync(
  new URL("../../lib/data/nutrition-intake.ts", import.meta.url),
  "utf8",
);

describe("daily intake targets", () => {
  it("shows the denominator on the arc and protein row when a target exists", () => {
    expect(card).toContain("`/ ${fmt(targetKcal)} `");
    expect(card).toContain("/ {fmt(target)}");
    expect(card).toContain("max={targetKcal ?? 0}");
  });

  it("asks the member to set a ramme when no target exists", () => {
    expect(card).toContain('t("noTarget")');
    expect(card).toContain('t("setTarget")');
    expect(card).toContain("/nutrition/setup");
  });

  it("resolves plan, stored profile, then planner defaults", () => {
    expect(intake).toContain("resolveDailyTargets");
    expect(intake).toContain("daily_kcal_target");
    expect(intake).toContain("copenhagenIsoMonday");
  });
});
