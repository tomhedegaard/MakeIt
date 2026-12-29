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
});
