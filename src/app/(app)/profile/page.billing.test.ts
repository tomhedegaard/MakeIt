import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const page = readFileSync(new URL("./page.tsx", import.meta.url), "utf8");
const billing = readFileSync(
  new URL("../../../lib/data/billing.ts", import.meta.url),
  "utf8",
);

describe("profile subscription status", () => {
  it("reads member_active_subscriptions through the existing billing helper", () => {
    expect(page).toContain("getActiveSubscriptions");
    expect(page).toContain('data-profile="subscription"');
    expect(page).toContain("billing.none");
    expect(page).toContain("billing.crewStatus");
    expect(billing).toContain("member_active_subscriptions");
    expect(billing).not.toMatch(/security_definer/i);
  });
});
