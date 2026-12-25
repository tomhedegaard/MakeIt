import { describe, expect, it } from "vitest";
import { formatSessionDate, formatWeekRange } from "./format-session-date";

describe("formatSessionDate", () => {
  it("names the month in Danish", () => {
    expect(formatSessionDate("2026-09-07", "da")).toMatch(/7\.\s*september/);
  });
});

describe("formatWeekRange", () => {
  it("labels the current December week with its month", () => {
    expect(formatWeekRange("2026-12-21", "2026-12-27", "da")).toBe(
      "21.–27. december",
    );
  });

  it("names both months when the week crosses a boundary", () => {
    expect(formatWeekRange("2026-12-28", "2027-01-03", "da")).toMatch(
      /december/,
    );
    expect(formatWeekRange("2026-12-28", "2027-01-03", "da")).toMatch(/januar/);
  });
});
