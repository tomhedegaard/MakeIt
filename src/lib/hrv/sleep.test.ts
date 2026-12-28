import { describe, expect, it } from "vitest";
import { hoursBetween, sleepSummary } from "./sleep";
import { validateLifestyleValue } from "./lifestyle";

describe("sleep without a wearable", () => {
  it("measures a night across midnight", () => {
    expect(hoursBetween("23:15", "06:45")).toBe(7.5);
    expect(hoursBetween("01:00", "08:00")).toBe(7);
  });

  it("summarises nights and needs three wake-up times for the spread", () => {
    expect(sleepSummary([])).toBeNull();
    expect(sleepSummary([{ hours: 7, wake: "06:30" }, { hours: 8 }])).toEqual({ nights: 2, avgHours: 7.5, wakeSpreadMin: null });
    expect(
      sleepSummary([{ hours: 7, wake: "06:30" }, { hours: 8, wake: "07:10" }, { hours: 6, wake: "06:45" }]),
    ).toEqual({ nights: 3, avgHours: 7, wakeSpreadMin: 40 });
  });

  it("keeps valid times on the stored value and drops bad ones", () => {
    expect(validateLifestyleValue("sleep_hours", { hours: 7.5, bed: "23:15", wake: "06:45" })).toEqual({
      hours: 7.5,
      bed: "23:15",
      wake: "06:45",
    });
    expect(validateLifestyleValue("sleep_hours", { hours: 7, bed: "25:00", wake: "06:45" })).toEqual({ hours: 7 });
  });
});
