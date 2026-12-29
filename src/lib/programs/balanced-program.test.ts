import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CURATED_ALTERNATIVES } from "@/lib/exercise/alternatives";
import { buildSessionSetRows } from "./assign-from-blueprint";

const sql = readFileSync("supabase/migrations/0080_balanced_health_program.sql", "utf8");
const rows = [...sql.matchAll(/where slug = '([^']+)'\), '[^']+', '[^']+', \d+,\s+'(\[.*?\])'::jsonb/g)].map((m) => ({
  slug: m[1],
  sets: JSON.parse(m[2]) as Record<string, number | null>[],
}));

describe("BAL-08 (0080)", () => {
  it("ships as a draft", () => {
    expect(sql).toMatch(/'Alle niveauer',\s+false,\s+'adult'/);
  });

  it("has a fixed list of stand-ins for every exercise", () => {
    expect(rows).toHaveLength(18);
    expect(rows.filter((r) => !CURATED_ALTERNATIVES[r.slug])).toEqual([]);
  });

  it("prescribes no kilos, and every set has exactly one kind of work", () => {
    for (const { sets } of rows) {
      const built = buildSessionSetRows([{ id: "x" }], [{ dayIdx: 0, exIdx: 0 }], [
        { position: 1, day_label: "", title: "", estimated_minutes: 45, exercises: [{ exercise_id: null, exercise_name: "", cue: null, position: 1, sets }] },
      ]);
      for (const s of built) {
        expect(s.target_weight ?? 0).toBe(0);
        expect([s.target_reps, s.target_seconds, s.target_distance_m].filter((v) => v != null)).toHaveLength(1);
      }
    }
  });

  it("0081 finds the rows 0080 wrote and puts both sides in every set", () => {
    const fix = readFileSync("supabase/migrations/0081_balanced_health_per_side.sql", "utf8");
    const oldCues = [...fix.matchAll(/and e\.cue = '([^']+)'/g)].map((m) => m[1]);
    expect(oldCues).toHaveLength(2);
    for (const cue of oldCues) expect(sql).toContain(`'${cue}'`);
    const oldSets = fix.match(/and e\.sets = '([^']+)'/)![1];
    expect(rows.find((r) => r.slug === "single-leg-balance")!.sets).toEqual(JSON.parse(oldSets));
    const newSets = JSON.parse(fix.match(/^\s+sets = '([^']+)'/m)![1]) as { seconds: number }[];
    expect(newSets.map((s) => s.seconds)).toEqual([60, 60]);
  });

  it("0082 puts a warm-up with stand-ins first on both strength days", () => {
    const warmup = readFileSync("supabase/migrations/0082_balanced_health_warmup.sql", "utf8");
    const titles = [...warmup.matchAll(/^\s+\('(Styrke [AB])', '/gm)].map((m) => m[1]);
    expect(titles).toEqual(["Styrke A", "Styrke B"]);
    for (const title of titles) expect(sql).toContain(`'${title}', 45)`);
    const slug = warmup.match(/where slug = '([^']+)'/)![1];
    expect(CURATED_ALTERNATIVES[slug]).toBeDefined();
    expect(rows.some((r) => r.slug === slug)).toBe(true);
  });
});
