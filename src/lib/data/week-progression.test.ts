import { beforeEach, describe, expect, it, vi } from "vitest";
import { basisAfterDeload, progressWeek, type PrevSession, type PrevSet } from "@/lib/data/program-generator";

/**
 * In-memory stand-in for the PostgREST builder, just enough for
 * maybeAdvanceWeek: filters, count, insert, update.
 */
type Row = Record<string, unknown>;
const db: Record<string, Row[]> = {};
let seq = 0;
let failOn = "";

function from(table: string) {
  const tests: ((r: Row) => boolean)[] = [];
  let mode: "select" | "insert" | "update" | "delete" = "select";
  let payload: Row = {};
  let inserted: Row[] = [];
  const rows = () => (mode === "insert" ? inserted : (db[table] ?? []).filter((r) => tests.every((t) => t(r))));
  const run = () => {
    const hit = rows();
    if (mode === "insert" && table === failOn) return { data: null as unknown as Row[], count: 0, error: { message: "nope" } };
    if (mode === "delete") db[table] = db[table].filter((r) => !hit.includes(r));
    if (mode === "update") hit.forEach((r) => Object.assign(r, payload));
    return { data: hit, count: hit.length, error: null };
  };
  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
    neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), q),
    delete: () => ((mode = "delete"), q),
    gte: (k: string, v: string) => (tests.push((r) => String(r[k]) >= v), q),
    in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
    order: () => q,
    insert: (v: Row | Row[]) => {
      mode = "insert";
      inserted = (Array.isArray(v) ? v : [v]).map((r) => ({ id: `new-${++seq}`, ...r }));
      (db[table] ??= []).push(...inserted);
      return q;
    },
    update: (v: Row) => ((mode = "update"), (payload = v), q),
    single: async () => ({ data: run().data[0], error: null }),
    maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
    then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
  };
  return q;
}

vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from }) }));
vi.mock("@/lib/youth/account", () => ({ isYouthAccount: async () => false }));

import { maybeAdvanceWeek } from "./week-progression";

function set(over: Partial<PrevSet> = {}): PrevSet {
  return {
    position: 1,
    target_reps: 5,
    target_weight: 100,
    target_rpe: 8,
    target_seconds: null,
    target_distance_m: null,
    rest_sec: 120,
    logged_reps: 5,
    logged_weight: 100,
    logged_rpe: 8,
    logged_at: "2027-01-01T10:00:00Z",
    ...over,
  };
}
const notLogged = { logged_reps: null, logged_weight: null, logged_rpe: null, logged_at: null };

function prevSession(sets: PrevSet[], over: Partial<PrevSession["exercises"][number]> = {}): PrevSession {
  return {
    day_label: "Dag A",
    title: "Styrke A",
    estimated_minutes: 45,
    exercises: [{ exercise_id: "ex-squat", exercise_name: "Back Squat", cue: null, position: 1, sets, ...over }],
  };
}
const nextSet = (s: PrevSet, deload = false) => progressWeek([prevSession([s])], deload)[0].exercises[0].sets[0];

function session(over: Row): Row {
  return {
    id: `s-${++seq}`,
    member_id: "m1",
    program_id: "p1",
    week: 1,
    status: "completed",
    created_at: "2027-01-01T08:00:00.000Z",
    ...prevSession([set()]),
    ...over,
  };
}
const inserted = () => db.sessions.filter((s) => String(s.id).startsWith("new-"));

beforeEach(() => {
  failOn = "";
  for (const k of Object.keys(db)) delete db[k];
  db.program_assignments = [
    { id: "a1", member_id: "m1", program_id: "p1", status: "active", current_week: 1, started_at: "2027-01-01T08:00:01.000Z", programs: { weeks: 8 } },
  ];
  db.members = [{ id: "m1", weekly_frequency: 4 }];
  db.sessions = [];
});

describe("maybeAdvanceWeek", () => {
  it("waits while a session is still open", async () => {
    db.sessions = [session({}), session({ status: "scheduled" })];
    expect(await maybeAdvanceWeek("m1")).toBeNull();
    expect(inserted()).toHaveLength(0);
  });

  it("starts next week after a rest day, counted from the last session trained", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-05T17:00:00Z") });
    try {
      db.sessions = [
        // 23:30 UTC on the 4th is already the 5th in Copenhagen.
        session({ day_label: "Dag B", completed_at: "2027-01-04T23:30:00Z" }),
        session({ completed_at: "2027-01-02T10:00:00Z" }),
        session({ day_label: "Dag C", status: "skipped", completed_at: null }),
      ];
      await maybeAdvanceWeek("m1");
      expect(inserted().map((s) => s.scheduled_for)).toEqual(["2027-01-07", "2027-01-08", "2027-01-10"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("moves on past a skipped session", async () => {
    db.sessions = [session({}), session({ status: "skipped", day_label: "Dag B" })];
    expect(await maybeAdvanceWeek("m1")).toEqual({ advancedTo: 2, isDeload: false });
    expect(inserted()).toHaveLength(2);
  });

  it("ignores another program's leftovers and an earlier run of the same one", async () => {
    db.sessions = [
      session({}),
      session({ program_id: "old", status: "scheduled" }),
      session({ created_at: "2026-11-01T08:00:00.000Z", status: "skipped" }),
    ];
    await maybeAdvanceWeek("m1");
    expect(inserted()).toHaveLength(1);
  });

  it("counts only the newest run when the program was restarted within minutes", async () => {
    db.sessions = [session({ created_at: "2027-01-01T07:55:00.000Z", status: "skipped" }), session({})];
    await maybeAdvanceWeek("m1");
    expect(inserted()).toHaveLength(1);
  });

  it("writes the week once when two calls race", async () => {
    db.sessions = [session({})];
    await Promise.all([maybeAdvanceWeek("m1"), maybeAdvanceWeek("m1")]);
    expect(inserted()).toHaveLength(1);
    expect(db.program_assignments[0].current_week).toBe(2);
  });

  it("leaves no half week behind when a write fails, and can try again", async () => {
    db.sessions = [session({})];
    failOn = "session_sets";
    expect(await maybeAdvanceWeek("m1")).toBeNull();
    expect(inserted()).toHaveLength(0);
    expect(db.program_assignments[0].current_week).toBe(1);
    failOn = "";
    expect(await maybeAdvanceWeek("m1")).toEqual({ advancedTo: 2, isDeload: false });
  });

  it("keeps the library link so demos and cues survive week 2", async () => {
    db.sessions = [session({})];
    await maybeAdvanceWeek("m1");
    expect(db.session_exercises[0].exercise_id).toBe("ex-squat");
  });

  it("does not duplicate a week the coach already laid out", async () => {
    db.sessions = [session({}), session({ week: 2, status: "scheduled" })];
    expect(await maybeAdvanceWeek("m1")).toEqual({ advancedTo: 2, isDeload: false });
    expect(inserted()).toHaveLength(0);
    expect(db.program_assignments[0].current_week).toBe(2);
  });

  it("builds week 5 on week 3, not on the 70 % deload", async () => {
    db.program_assignments[0].current_week = 4;
    db.sessions = [
      session({ week: 3 }),
      session({ week: 4, ...prevSession([set({ target_weight: 70, logged_weight: 70, target_rpe: null })]), title: "Styrke A · DELOAD" }),
    ];
    await maybeAdvanceWeek("m1");
    expect(inserted()[0].title).toBe("Styrke A");
    expect(db.session_sets[0]).toMatchObject({ target_weight: 102.5, target_rpe: 8 });
  });
});

describe("progressWeek", () => {
  it("keeps asking for a weight until one is logged", () => {
    expect(nextSet(set({ target_weight: null, ...notLogged })).weight).toBeNull();
    expect(nextSet(set({ target_weight: null, ...notLogged }), true).weight).toBeNull();
    expect(nextSet(set({ target_weight: null, logged_weight: 60 })).weight).toBe(62.5);
    expect(nextSet(set({ target_weight: null, logged_weight: 100 }), true).weight).toBe(70);
  });

  it("holds the weight for a set that was never done", () => {
    expect(nextSet(set(notLogged)).weight).toBe(100);
  });

  it("carries time and distance", () => {
    const s = nextSet(set({ target_reps: null, target_weight: 0, target_seconds: 240, logged_weight: 0 }));
    expect(s).toMatchObject({ reps: null, weight: 0, seconds: 240, distanceM: null });
    expect(nextSet(set({ target_distance_m: 30 })).distanceM).toBe(30);
  });

  const planned = { exercise_id: "ex-squat", exercise_name: "Back Squat", cue: "Bryst op", weights: [{ position: 1, weight: 100 }] };

  it("goes back to the planned lift after a swap for today only", () => {
    const wk = prevSession([set({ target_weight: null, logged_weight: 24 })], { exercise_id: "ex-goblet", exercise_name: "Goblet Squat", planned });
    const ex = progressWeek([wk], false)[0].exercises[0];
    expect(ex).toMatchObject({ exerciseId: "ex-squat", name: "Back Squat", cue: "Bryst op" });
    expect(ex.sets[0].weight).toBe(100);
  });

  it("keeps each lift's own weight when the coach removed one in the deload", () => {
    const lift = (name: string, position: number, kg: number) => ({
      exercise_id: name, exercise_name: name, cue: null, position, sets: [set({ target_weight: kg })],
    });
    const week = (...exercises: PrevSession["exercises"]) => [{ ...prevSession([]), exercises }];
    const got = basisAfterDeload(
      week(lift("A", 1, 10), lift("B", 2, 20), lift("C", 3, 30)),
      week(lift("A", 1, 7), lift("C", 2, 21)),
    )[0].exercises;
    expect(got.map((e) => [e.exercise_name, e.position, e.sets[0].target_weight])).toEqual([["A", 1, 10], ["C", 2, 30]]);
  });

  it("carries a permanent swap made in the deload week, but not a one-day one", () => {
    const before = [prevSession([set()])];
    const swap = { exercise_id: "ex-goblet", exercise_name: "Goblet Squat" };
    const kept = basisAfterDeload(before, [prevSession([set()], swap)])[0].exercises[0];
    expect(kept.exercise_id).toBe("ex-goblet");
    expect(kept.sets[0].target_weight).toBeNull();
    const oneDay = basisAfterDeload(before, [prevSession([set()], { ...swap, planned })])[0].exercises[0];
    expect(oneDay.exercise_id).toBe("ex-squat");
  });
});
