import { beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_EXERCISES } from "@/lib/data/exercise-mocks";

type Row = Record<string, unknown>;
const writes: { table: string; values: Row; ids: unknown }[] = [];
let row: Row;
let coming: Row[] = [];
let youth = false;

const bySlug = (slug: string) => MOCK_EXERCISES.find((e) => e.slug === slug)!;

function from(table: string) {
  let cols = "";
  let values: Row | null = null;
  let ids: unknown = null;
  const q = {
    select: (c: string) => ((cols = c), q),
    eq: (k: string, v: unknown) => (k === "id" && (ids = v), q),
    in: (_k: string, v: unknown) => ((ids = v), q),
    is: () => q,
    gt: () => q,
    update: (v: Row) => ((values = v), q),
    maybeSingle: async () => ({
      data: table === "exercises" ? MOCK_EXERCISES.find((e) => e.id === ids) : row,
    }),
    then: (ok: (v: unknown) => unknown) => {
      if (values) writes.push({ table, values, ids });
      // The only list read that asks for day_label is "the coming weeks".
      return Promise.resolve({ data: cols.includes("day_label") ? coming : [], error: null }).then(ok);
    },
  };
  return q;
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from, auth: { getUser: async () => ({ data: { user: { id: "m1" } } }) } }),
}));
vi.mock("@/lib/youth/account", () => ({ isYouthAccount: async () => youth }));
vi.mock("@/lib/data/exercises", () => ({
  getExerciseBySlug: async (slug: string) => bySlug(slug),
  listPublishedExercises: async () => MOCK_EXERCISES,
}));

import { listSwapOptions, swapExercise } from "./exercise-swap";

const squat = bySlug("back-squat");
const front = bySlug("front-squat");
const planned = { exercise_id: squat.id, exercise_name: "Back Squat", cue: "Bryst op", weights: [{ position: 1, weight: 100 }] };

beforeEach(() => {
  writes.length = 0;
  coming = [];
  youth = false;
  row = {
    id: "se1",
    exercise_id: squat.id,
    exercise_name: "Back Squat",
    cue: "Bryst op",
    planned: null,
    exercise: { slug: "back-squat" },
    session: { id: "s1", member_id: "m1", program_id: "p1", week: 2, day_label: "Dag A", status: "active" },
    sets: [{ id: "set1", position: 1, target_weight: 100, logged_at: null }],
  };
});

describe("swapExercise", () => {
  it("remembers the planned exercise when it is only for today", async () => {
    const res = await swapExercise({ sessionExerciseId: "se1", slug: "front-squat", scope: "today" });
    expect(res).toMatchObject({ name: front.name, weights: { set1: null }, swappedFrom: "Back Squat" });
    // The old kilos go before the name changes.
    expect(writes.map((w) => w.table)).toEqual(["session_sets", "session_exercises"]);
    expect(writes[0].values).toEqual({ target_weight: null });
    expect(writes[1].values).toMatchObject({ exercise_id: front.id, planned });
  });

  it("changes the coming weeks too when it is from now on", async () => {
    coming = [{ id: "se9" }];
    const res = await swapExercise({ sessionExerciseId: "se1", slug: "front-squat", scope: "program" });
    expect(res?.swappedFrom).toBeNull();
    expect(writes[1].values.planned).toBeNull();
    expect(writes.slice(2).map((w) => [w.table, w.ids])).toEqual([["session_sets", ["se9"]], ["session_exercises", ["se9"]]]);
  });

  it("gives the original back with its weights", async () => {
    Object.assign(row, { exercise_id: front.id, exercise_name: front.name, exercise: { slug: "front-squat" }, planned });
    const options = await listSwapOptions("se1");
    expect(options?.[0]).toMatchObject({ slug: "back-squat", original: true });
    expect(options?.some((o) => o.slug === "front-squat")).toBe(false);
    const res = await swapExercise({ sessionExerciseId: "se1", slug: "back-squat", scope: "today" });
    expect(res).toMatchObject({ name: "Back Squat", weights: { set1: 100 }, swappedFrom: null });
    expect(writes[1].values).toMatchObject({ exercise_id: squat.id, cue: "Bryst op", planned: null });
  });

  it("refuses an exercise that was not offered, logged sets, finished sessions and MakeIt Ung", async () => {
    const swap = () => swapExercise({ sessionExerciseId: "se1", slug: "front-squat", scope: "today" });
    expect(await swapExercise({ sessionExerciseId: "se1", slug: "bench", scope: "today" })).toBeNull();
    youth = true;
    expect(await swap()).toBeNull();
    youth = false;
    (row.sets as Row[])[0].logged_at = "2027-01-01";
    expect(await swap()).toBeNull();
    (row.sets as Row[])[0].logged_at = null;
    (row.session as Row).status = "completed";
    expect(await swap()).toBeNull();
    expect(writes).toEqual([]);
  });
});
