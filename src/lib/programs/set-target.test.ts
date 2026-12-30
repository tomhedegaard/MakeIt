import { describe, expect, it } from "vitest";
import { formatSeconds, formatSetTarget, setKind } from "./set-target";

const u = { reps: "reps", kg: "kg", sec: "sek.", min: "min", m: "m" };

describe("set targets", () => {
  it("tells reps, time and distance apart", () => {
    expect(setKind({})).toBe("reps");
    expect(setKind({ seconds: 30 })).toBe("time");
    expect(setKind({ distanceM: 30 })).toBe("distance");
  });
  it("prints durations", () => {
    expect([30, 60, 90, 240, 2700].map((s) => formatSeconds(s, u))).toEqual(["30 sek.", "1 min", "1:30 min", "4 min", "45 min"]);
  });
  it("prints the whole target", () => {
    expect(formatSetTarget({ reps: 5, weight: 100, rpe: 8 }, u)).toBe("5 reps · 100 kg · RPE 8");
    expect(formatSetTarget({ seconds: 240, weight: 0, rpe: 8 }, u)).toBe("4 min · RPE 8");
    expect(formatSetTarget({ distanceM: 30, weight: null }, u, { choose: "Vælg selv" })).toBe("30 m · Vælg selv");
    expect(formatSetTarget({ weight: 0 }, u)).toBe("-");
  });
});
