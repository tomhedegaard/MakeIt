import { describe, expect, it } from "vitest";
import { demoEstimateMeal, demoIdentifyMeal } from "./nutrition-estimate-demo";
import { finalizeEstimate } from "./nutrition-estimate";

describe("demoIdentifyMeal", () => {
  it("asks about sauce when a photo note mentions it", () => {
    const result = demoIdentifyMeal({
      photo: { base64: "abc", mediaType: "image/jpeg" },
      text: "kylling med sovs",
    });
    expect(result.foodVisible).toBe(true);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]?.prompt).toMatch(/sovs/i);
  });

  it("returns no food when the text says so", () => {
    expect(demoIdentifyMeal({ text: "ingen mad på tallerkenen" }).foodVisible).toBe(false);
  });

  it("skips questions for a clear text meal", () => {
    const result = demoIdentifyMeal({ text: "2 æg og rugbrød" });
    expect(result.foodVisible).toBe(true);
    expect(result.questions).toEqual([]);
  });
});

describe("demoEstimateMeal", () => {
  it("parses Danish text into items whose totals sit inside the interval", () => {
    const est = demoEstimateMeal({ text: "2 æg, rugbrød og en kaffe med mælk" }, []);
    expect(est).not.toBeNull();
    expect(est!.items.map((i) => i.name)).toEqual(expect.arrayContaining(["æg", "rugbrød", "kaffe", "mælk"]));
    expect(est!.items.find((i) => i.name === "æg")?.grams).toBe(120);
    expect(est!.totals.kcal).toBeGreaterThan(0);
    expect(est!.totals.kcal).toBeGreaterThanOrEqual(est!.kcalRange.low);
    expect(est!.totals.kcal).toBeLessThanOrEqual(est!.kcalRange.high);
    expect(finalizeEstimate({
      assumption: est!.assumption,
      confidence: est!.confidence,
      confidenceReason: est!.confidenceReason,
      items: est!.items,
      kcalRange: est!.kcalRange,
    })).not.toBeNull();
  });

  it("uses a standard plate for a photo without text", () => {
    const est = demoEstimateMeal({ photo: { base64: "abc", mediaType: "image/jpeg" } }, []);
    expect(est?.items.length).toBeGreaterThan(1);
    expect(est?.confidence).toBe("low");
  });

  it("adds the member's sauce answer as its own item", () => {
    const est = demoEstimateMeal(
      { photo: { base64: "abc", mediaType: "image/jpeg" }, text: "kylling med sovs" },
      [{ prompt: "Hvad er sovsen?", answer: "Soyasauce" }],
    );
    expect(est?.items.some((i) => i.name === "Soyasauce")).toBe(true);
  });
});
