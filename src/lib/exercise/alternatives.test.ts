import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MOCK_EXERCISES } from "@/lib/data/exercise-mocks";
import { CURATED_ALTERNATIVES, MAX_ALTERNATIVES, isFast, rankAlternatives, weightAfterSwap } from "./alternatives";

const ex = (slug: string, pattern: string, equipment: string, ...primaryMuscles: string[]) => ({ slug, pattern, equipment, primaryMuscles });

const library = [
  "supabase/seed-exercises.sql",
  "supabase/migrations/0052_exercise_library_expansion.sql",
  "supabase/migrations/0066_exercise_library_expansion_2.sql",
]
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");

describe("curated alternatives", () => {
  it("only names exercises that exist in the library", () => {
    const slugs = Object.entries(CURATED_ALTERNATIVES).flatMap(([k, v]) => [k, ...v]);
    expect(slugs.filter((s) => !library.includes(`('${s}',`))).toEqual([]);
  });

  it("never lists an exercise as its own stand-in, twice, or more than fits", () => {
    for (const [slug, list] of Object.entries(CURATED_ALTERNATIVES)) {
      expect(list).not.toContain(slug);
      expect(new Set(list).size).toBe(list.length);
      expect(list.length).toBeLessThanOrEqual(MAX_ALTERNATIVES);
    }
  });
});

describe("rankAlternatives", () => {
  it("keeps the trainer's order", () => {
    const got = rankAlternatives(ex("box-jump", "squat", "bodyweight", "quads"), [
      ex("tuck-jump", "jump", "bodyweight", "quads"),
      ex("broad-jump", "jump", "bodyweight", "quads"),
      ex("back-squat", "squat", "barbell", "quads"),
    ]);
    expect(got.map((e) => e.slug)).toEqual(["broad-jump", "tuck-jump"]);
  });

  it("offers the way back from a stand-in without a list of its own", () => {
    const got = rankAlternatives(ex("tuck-jump", "jump", "bodyweight", "quads"), [
      ex("box-jump", "squat", "bodyweight", "quads"),
      ex("broad-jump", "jump", "bodyweight", "quads"),
    ]);
    expect(got.map((e) => e.slug)).toEqual(["box-jump"]);
  });

  it("matches pattern and muscle, and leaves fast lifts out", () => {
    const got = rankAlternatives(ex("front-squat", "squat", "barbell", "quads", "glutes"), [
      ex("front-squat", "squat", "barbell", "quads", "glutes"),
      ex("box-jump", "squat", "bodyweight", "quads", "glutes"),
      ex("hamstring-thing", "squat", "machine", "hamstrings"),
      ex("rdl", "hinge", "barbell", "glutes"),
      ex("leg-press", "squat", "machine", "quads"),
      ex("goblet", "squat", "dumbbell", "quads", "glutes"),
    ]);
    expect(got.map((e) => e.slug)).toEqual(["goblet", "leg-press"]);
  });

  it("does not offer an isolation lift for a press or a pull", () => {
    const names = (slug: string) =>
      rankAlternatives(MOCK_EXERCISES.find((e) => e.slug === slug)!, MOCK_EXERCISES).map((e) => e.slug);
    expect(names("ohp")).toEqual(["dip"]);
    expect(names("pull-up")).not.toContain("barbell-curl");
  });

  it("does not fill the short list with one kind of equipment", () => {
    const bars = Array.from({ length: 9 }, (_, i) => ex(`bar-${i}`, "squat", "barbell", "quads"));
    const got = rankAlternatives(ex("x", "squat", "barbell", "quads"), [...bars, ex("db", "squat", "dumbbell", "quads")]);
    expect(got.slice(0, 3).map((e) => e.slug)).toEqual(["bar-0", "bar-1", "db"]);
    expect(got.filter((e) => e.equipment === "barbell")).toHaveLength(MAX_ALTERNATIVES);
  });

  it("gives a fast lift without a fixed list nothing", () => {
    const push = ex("push-press", "push-vertical", "barbell", "front_delts");
    expect(isFast(push)).toBe(true);
    expect(isFast(ex("snatch-grip-deadlift", "hinge", "barbell"))).toBe(false);
    expect(rankAlternatives(push, [ex("ohp", "push-vertical", "barbell", "front_delts")])).toEqual([]);
  });
});

it("drops the old weight", () => {
  expect(weightAfterSwap("dumbbell")).toBeNull();
  expect(weightAfterSwap(null)).toBeNull();
  expect(weightAfterSwap("bodyweight")).toBe(0);
});
