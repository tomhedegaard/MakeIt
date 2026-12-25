import { describe, expect, it } from "vitest";
import { resolveDashboardTodayHero } from "./today-hero";

describe("resolveDashboardTodayHero", () => {
  it("keeps the session card when today has an open pas", () => {
    expect(
      resolveDashboardTodayHero({
        hasOpenTodaySession: true,
        hasActiveProgram: true,
        sessionState: "assigned",
      }),
    ).toBe("session");
  });

  it("shows rest day when an active program has no session today", () => {
    expect(
      resolveDashboardTodayHero({
        hasOpenTodaySession: false,
        hasActiveProgram: true,
        sessionState: "rest",
      }),
    ).toBe("rest");
  });

  it("shows rest day when the program is known and the session query failed", () => {
    expect(
      resolveDashboardTodayHero({
        hasOpenTodaySession: false,
        hasActiveProgram: true,
        sessionState: null,
      }),
    ).toBe("rest");
  });

  it("asks to choose a program only when none is active", () => {
    expect(
      resolveDashboardTodayHero({
        hasOpenTodaySession: false,
        hasActiveProgram: false,
        sessionState: "rest",
      }),
    ).toBe("no-program");
  });

  it("does not call a finished training day a rest day", () => {
    expect(
      resolveDashboardTodayHero({
        hasOpenTodaySession: false,
        hasActiveProgram: true,
        sessionState: "done",
      }),
    ).toBe("no-program");
    expect(
      resolveDashboardTodayHero({
        hasOpenTodaySession: false,
        hasActiveProgram: true,
        sessionState: "skipped",
      }),
    ).toBe("no-program");
  });
});
