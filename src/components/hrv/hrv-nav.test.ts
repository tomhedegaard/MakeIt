import { describe, expect, it } from "vitest";
import { isHrvTabActive, normalizeHrvPath } from "./hrv-nav";

describe("HRV tab matching", () => {
  it("strips trailing slashes", () => {
    expect(normalizeHrvPath("/hrv/")).toBe("/hrv");
    expect(normalizeHrvPath("/hrv/trends/")).toBe("/hrv/trends");
  });

  it("marks only the matching tab, including nested learn", () => {
    expect(isHrvTabActive("/hrv", "/hrv")).toBe(true);
    expect(isHrvTabActive("/hrv/", "/hrv")).toBe(true);
    expect(isHrvTabActive("/hrv", "/hrv/trends")).toBe(false);
    expect(isHrvTabActive("/hrv/trends", "/hrv/trends")).toBe(true);
    expect(isHrvTabActive("/hrv/insights", "/hrv/trends")).toBe(false);
    expect(isHrvTabActive("/hrv/insights", "/hrv/insights")).toBe(true);
    expect(isHrvTabActive("/hrv/learn", "/hrv/learn")).toBe(true);
    expect(isHrvTabActive("/hrv/learn/adaptive", "/hrv/learn")).toBe(true);
    expect(isHrvTabActive("/hrv/learn", "/hrv")).toBe(false);
  });
});
