import { describe, expect, it } from "vitest";

import { pickDashboardTodaySession } from "./pick-today-session";
import {
  buildWeekStrip,
  compressSessionLabel,
  normalizeDayLabel,
  type WeekStripSession,
} from "./week-strip";

function row(
  partial: Partial<WeekStripSession> &
    Pick<WeekStripSession, "id" | "status" | "dayLabel" | "scheduledFor">,
): WeekStripSession {
  return {
    title: partial.dayLabel ?? "",
    ...partial,
  };
}

/** Live @tomtesty2 week-1 rows. */
const TOMTESTY2: WeekStripSession[] = [
  row({
    id: "a",
    status: "active",
    scheduledFor: "2026-09-07",
    dayLabel: "Dag A — Squat",
    title: "Squat fokus + posterior chain",
  }),
  row({
    id: "b",
    status: "scheduled",
    scheduledFor: "2026-09-08",
    dayLabel: "Dag B — Bench",
    title: "Pause-bench + horisontalt træk",
  }),
  row({
    id: "c",
    status: "scheduled",
    scheduledFor: "2026-09-09",
    dayLabel: "Dag C — Deadlift",
    title: "Deadlift fokus + benstyrke",
  }),
];

function pulsed(days: ReturnType<typeof buildWeekStrip>) {
  return days.filter((d) => d.today);
}

describe("buildWeekStrip — tomtesty2", () => {
  it("keeps the current ISO week and pulses calendar today, not yesterday's open Dag A", () => {
    const pick = pickDashboardTodaySession(TOMTESTY2, "2026-09-08");
    expect(pick?.dayLabel).toBe("Dag B — Bench");

    const week = buildWeekStrip({ sessions: TOMTESTY2, todayIso: "2026-09-08" });
    expect(week[0]?.iso).toBe("2026-09-07");
    expect(week[6]?.iso).toBe("2026-09-13");

    const pulse = pulsed(week);
    expect(pulse).toHaveLength(1);
    expect(pulse[0]?.iso).toBe("2026-09-08");
    expect(pulse[0]?.sessionLabel).toBe("Bench");

    const monday = week.find((d) => d.iso === "2026-09-07");
    expect(monday?.sessionLabel).toBe("Squat");
    expect(monday?.today).toBe(false);
  });

  it("moves the pulse to Dag C / Deadlift on Wednesday once A is closed", () => {
    const afterA = TOMTESTY2.map((s) =>
      s.id === "a" ? { ...s, status: "completed" as const } : s,
    );
    const week = buildWeekStrip({
      sessions: afterA,
      todayIso: "2026-09-09",
    });
    const pulse = pulsed(week);
    expect(pulse).toHaveLength(1);
    expect(pulse[0]?.iso).toBe("2026-09-09");
    expect(pulse[0]?.sessionLabel).toBe("Deadlift");
    expect(week.find((d) => d.iso === "2026-09-07")?.today).toBe(false);
  });
});

describe("buildWeekStrip — current calendar week, not a stale program week", () => {
  it("shows 21–27 December when today is 25 Dec 2026, even if open sessions sit in September", () => {
    const week = buildWeekStrip({
      sessions: TOMTESTY2,
      todayIso: "2026-12-25",
    });
    expect(week.map((d) => d.iso)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
    expect(week.every((d) => d.date >= 21 && d.date <= 27)).toBe(true);
    expect(week.some((d) => d.sessionId === "a")).toBe(false);
    const pulse = pulsed(week);
    expect(pulse).toHaveLength(1);
    expect(pulse[0]?.iso).toBe("2026-12-25");
  });

  it("does not jump to the previous Sunday's week when Dag A is leftover", () => {
    const rows: WeekStripSession[] = [
      row({
        id: "a",
        status: "active",
        scheduledFor: "2026-09-06",
        dayLabel: "Dag A — Squat",
      }),
      row({
        id: "b",
        status: "scheduled",
        scheduledFor: "2026-09-07",
        dayLabel: "Dag B — Bench",
      }),
      row({
        id: "c",
        status: "scheduled",
        scheduledFor: "2026-09-08",
        dayLabel: "Dag C — Deadlift",
      }),
      row({
        id: "d",
        status: "scheduled",
        scheduledFor: "2026-09-09",
        dayLabel: "Dag D — Hyper",
      }),
    ];

    const week = buildWeekStrip({ sessions: rows, todayIso: "2026-09-09" });
    expect(week[0]?.iso).toBe("2026-09-07");
    expect(week.some((d) => d.iso === "2026-09-06")).toBe(false);
    const pulse = pulsed(week);
    expect(pulse).toHaveLength(1);
    expect(pulse[0]?.iso).toBe("2026-09-09");
    expect(pulse[0]?.sessionLabel).toBe("Hyper");
  });
});

describe("compressSessionLabel", () => {
  it("keeps the lift name after the em-dash", () => {
    expect(compressSessionLabel("Dag A — Squat", "Squat fokus")).toBe("Squat");
    expect(compressSessionLabel("Dag B — Bench", "")).toBe("Bench");
  });

  it("accepts en-dash, interpunct and plain hyphen as separator", () => {
    expect(compressSessionLabel("Dag A – Squat", "")).toBe("Squat");
    expect(compressSessionLabel("Dag A · Squat", "")).toBe("Squat");
    expect(compressSessionLabel("Dag A - Squat", "")).toBe("Squat");
  });

  it("falls back to the first word when there is no separator", () => {
    expect(compressSessionLabel("Squat fokus", "")).toBe("Squat");
    expect(compressSessionLabel(null, "Bench dag")).toBe("Bench");
  });

  it("does not split on a hyphen inside a compound word", () => {
    expect(compressSessionLabel("Dødløft-teknik", "")).toBe("Dødløft-tekn");
  });

  it("prefers the em-dash when several separators are present", () => {
    expect(compressSessionLabel("Dag A · nej — Squat", "")).toBe("Squat");
  });

  it("returns a plain hyphen when nothing is left", () => {
    expect(compressSessionLabel(null, "")).toBe("-");
  });
});

describe("normalizeDayLabel", () => {
  it("swaps a stored em or en dash separator for ·", () => {
    expect(normalizeDayLabel("Dag A — Squat")).toBe("Dag A · Squat");
    expect(normalizeDayLabel("Dag A – Squat")).toBe("Dag A · Squat");
    expect(normalizeDayLabel("Dag A—Squat")).toBe("Dag A · Squat");
    expect(normalizeDayLabel("Dag A - Squat")).toBe("Dag A · Squat");
  });

  it("leaves a label that already uses · alone", () => {
    expect(normalizeDayLabel("Dag A · Squat")).toBe("Dag A · Squat");
    expect(normalizeDayLabel("Squat fokus")).toBe("Squat fokus");
  });

  it("does not split a compound word on its hyphen", () => {
    expect(normalizeDayLabel("Dødløft-teknik")).toBe("Dødløft-teknik");
  });

  it("drops a leading or trailing separator instead of stranding it", () => {
    expect(normalizeDayLabel("— Squat")).toBe("Squat");
    expect(normalizeDayLabel("Dag A —")).toBe("Dag A");
  });

  it("normalises every separator in the label", () => {
    expect(normalizeDayLabel("Dag A — Squat – tungt")).toBe(
      "Dag A · Squat · tungt",
    );
  });

  it("trims and survives an empty label", () => {
    expect(normalizeDayLabel("  Dag A — Squat  ")).toBe("Dag A · Squat");
    expect(normalizeDayLabel("")).toBe("");
  });
});
