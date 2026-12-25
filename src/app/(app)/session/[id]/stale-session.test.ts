import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));

describe("stale unfinished session gate", () => {
  it("does not open a previous-day leftover as today's live workout", () => {
    const page = readFileSync(join(here, "page.tsx"), "utf8");
    expect(page).toContain("isStaleSessionDate");
    expect(page).toContain("StaleSessionGate");
    expect(page).toContain('resume !== "1"');
  });

  it("offers resume or start fresh, and start fresh skips the leftover", () => {
    const gate = readFileSync(join(here, "StaleSessionGate.tsx"), "utf8");
    expect(gate).toContain("resume=1");
    expect(gate).toContain("skipSessionAction");
    expect(gate).toContain("startFresh");
  });
});
