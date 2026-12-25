/**
 * @vitest-environment jsdom
 */
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import da from "../../../../messages/da/index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const identifyMealAction = vi.fn();
const estimateMealAction = vi.fn();
const logEstimatedMealAction = vi.fn();
const logOffPlanAction = vi.fn();

vi.mock("./actions", () => ({
  identifyMealAction: (...args: unknown[]) => identifyMealAction(...args),
  estimateMealAction: (...args: unknown[]) => estimateMealAction(...args),
  logEstimatedMealAction: (...args: unknown[]) => logEstimatedMealAction(...args),
  logOffPlanAction: (...args: unknown[]) => logOffPlanAction(...args),
}));

vi.mock("@/components/nutrition/StreakCelebration", () => ({
  default: () => null,
}));

import OffPlanLogButton from "./OffPlanLogButton";

const estimate = {
  assumption: "Estimeret ud fra teksten: skyr og havregryn.",
  confidence: "medium" as const,
  confidenceReason: "Demo-estimat ud fra den skrevne beskrivelse.",
  items: [
    { name: "skyr", grams: 150, kcal: 90, proteinG: 16, carbsG: 6, fatG: 0 },
    { name: "havregryn", grams: 40, kcal: 150, proteinG: 5, carbsG: 27, fatG: 3 },
  ],
  totals: { kcal: 240, proteinG: 21, carbsG: 33, fatG: 3 },
  kcalRange: { low: 180, high: 300 },
};

let root: Root;
let host: HTMLDivElement;

function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => {
    root.render(
      <NextIntlClientProvider locale="da" timeZone="Europe/Copenhagen" messages={da}>
        <OffPlanLogButton estimateEnabled />
      </NextIntlClientProvider>,
    );
  });
}

function click(text: string) {
  const btn = Array.from(document.querySelectorAll("button")).find((el) => el.textContent?.includes(text));
  if (!btn) throw new Error(`No button ${text}. Have: ${Array.from(document.querySelectorAll("button")).map((b) => b.textContent).join(" | ")}`);
  act(() => {
    btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function fillMeal(text: string) {
  const area = document.querySelector("textarea") as HTMLTextAreaElement;
  expect(area).toBeTruthy();
  await act(async () => {
    const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
    proto?.set?.call(area, text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("OffPlanLogButton estimate sheet", () => {
  beforeEach(() => {
    identifyMealAction.mockResolvedValue({ status: "ok", result: { foodVisible: true, questions: [] } });
    estimateMealAction.mockResolvedValue({ status: "ok", estimate });
    logEstimatedMealAction.mockResolvedValue({ ok: true, streakMilestone: null });
    mount();
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.clearAllMocks();
  });

  it("scales kcal and macros with the portion stepper, then saves the approved numbers", async () => {
    click("+ Spiste noget andet");
    click("Skriv det");
    await fillMeal("skyr og havregryn");
    click("Estimér");
    await flush();
    await flush();

    expect(document.body.textContent).toContain("HQ-estimat");
    expect(document.body.textContent).toContain("240");

    const twice = document.querySelector('button[aria-label="Portion 2"]') as HTMLButtonElement;
    expect(twice).toBeTruthy();
    act(() => {
      twice.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(document.body.textContent).toMatch(/480/);
    expect(document.body.textContent).toMatch(/42 g/);

    click("Godkend");
    await flush();
    expect(logEstimatedMealAction).toHaveBeenCalled();
    const form = logEstimatedMealAction.mock.calls[0][0] as FormData;
    const approved = JSON.parse(String(form.get("approved")));
    expect(approved.kcal).toBe(240 * 2);
    expect(approved.proteinG).toBe(42);
    expect(approved.carbsG).toBe(66);
    expect(approved.fatG).toBe(6);
    expect(approved.edited).toBe(false);
  });

  it("lets the member override the numbers before saving", async () => {
    click("+ Spiste noget andet");
    click("Skriv det");
    await fillMeal("skyr og havregryn");
    click("Estimér");
    await flush();
    await flush();
    click("Ret selv");
    const kcal = document.querySelector('input[name="kcal"]') as HTMLInputElement;
    await act(async () => {
      const proto = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      proto?.set?.call(kcal, "300");
      kcal.dispatchEvent(new Event("input", { bubbles: true }));
    });
    click("Gem måltid");
    await flush();
    const form = logEstimatedMealAction.mock.calls[0][0] as FormData;
    const approved = JSON.parse(String(form.get("approved")));
    expect(approved.kcal).toBe(300);
    expect(approved.edited).toBe(true);
  });

  it("falls back to the manual fields when HQ cannot estimate", async () => {
    identifyMealAction.mockResolvedValue({ status: "unavailable" });
    click("+ Spiste noget andet");
    click("Skriv det");
    await fillMeal("noget ukendt");
    click("Estimér");
    await flush();
    await flush();
    expect(document.body.textContent).toContain("Indtast selv");
    expect(document.querySelector('input[name="kcal"]')).toBeTruthy();
  });
});
