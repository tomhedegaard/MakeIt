import { describe, expect, it } from "vitest";
import { formatScienceText } from "./format";

describe("formatScienceText", () => {
  // Left: what the pipeline stores for Europe PMC markup, or a stored title.
  it.each([
    ["NO 3 -tilskud", "NO₃⁻-tilskud"],
    ["NO3-tilskud", "NO₃⁻-tilskud"],
    ["NO 3 - -rich beetroot", "NO₃⁻-rich beetroot"],
    ["NO 3 - supplementation", "NO₃⁻ supplementation"],
    ["nitrate (NO 3 - ), and", "nitrate (NO₃⁻), and"],
    ["NO 3 - /day", "NO₃⁻/day"],
    ["nitrite (NO 2 -)", "nitrite (NO₂⁻)"],
    ["NO2-induced", "NO₂-induced"],
    ["NO<sub>3</sub><sup>-</sup> and <i>Coffea arabica</i>", "NO₃⁻ and Coffea arabica"],
    ["VO 2max and VO 2 max, VO 2 peak", "VO₂max and VO₂max, VO₂peak"],
    ["V\u0307O 2 max", "V\u0307O₂max"],
    ["VO 2 uptake", "VO₂ uptake"],
    ["H 2 O, CO 2 and SpO2", "H₂O, CO₂ and SpO₂"],
    ["( I 2 = 45%)", "(I² = 45%)"],
    ["25 kg/m 2 ,", "25 kg/m²,"],
  ])("%s", (stored, shown) => {
    expect(formatScienceText(stored)).toBe(shown);
  });

  it.each([
    "SMD = -1.40, p < 0.05 and n > 30",
    "MD + 0.37 kg (95% CI 0.1 to 2.3)",
    "VO 25 and CO 2.5",
    "vitamin B12, omega-3 and type 2 diabetes",
  ])("leaves ordinary numbers alone: %s", (text) => {
    expect(formatScienceText(text)).toBe(text);
  });
});
