// src/lib/science/format.ts
// Display only. The pipeline stores abstracts with the markup stripped, so
// NO<sub>3</sub><sup>-</sup> is kept as "NO 3 -". verifyNumbers checks summaries
// against that stored text, so formulas are repaired here, on the way out, and
// never in the pipeline.
// ponytail: a fixed list of the formulas training research uses; add a line
// when the feed shows a new one.

const SUB: Record<string, string> = { "2": "₂", "3": "₃" };
const NOT_IN_NUMBER = "(?!\\d|[.,]\\d)";

// Nitrate, nitrite, bicarbonate. "NO 3 -tilskud" has one dash left for both the
// charge and the hyphen.
const ION_HYPHEN = /\b(NO|HCO) ?([23]) ?[-−⁻](?=\p{L})/gu;
const ION = /\b(NO|HCO) ?([23])(?!\d|[.,]\d)(?: ?([-−⁻])(?! ?\d)(?: (?=[-,.;:)/]))?)?/g;
// VO2 (also with the dot above the V), CO2, SpO2, with a trailing max/peak.
const GAS = new RegExp(`(?<!\\p{L})(V\\u0307?O|CO|SpO) ?2${NOT_IN_NUMBER}(?: ?(max|peak)\\b)?`, "gu");

export function formatScienceText(text: string): string {
  return (
    text
      // Titles are stored with their tags. Known tags only: "p < 0.05" survives.
      .replace(/<\/?(?:i|b|u|em|strong|sub|sup)>/gi, "")
      // NO2 is also nitrogen dioxide, so there a lone dash is only a hyphen.
      .replace(ION_HYPHEN, (_m, base, digit) => `${base}${SUB[digit]}${digit === "3" ? "⁻" : ""}-`)
      .replace(ION, (_m, base, digit, charge) => `${base}${SUB[digit]}${charge ? "⁻" : ""}`)
      .replace(GAS, (_m, base, suffix) => `${base}₂${suffix ?? ""}`)
      .replace(/\bH ?2 ?O\b/g, "H₂O")
      .replace(/\bI ?2(?= ?[=<>≤≥])/g, "I²")
      .replace(/\bkg\/m ?2\b/g, "kg/m²")
      // Spaces left where a tag met a bracket or a comma.
      .replace(/\( +/g, "(")
      .replace(/ +(?=[),])/g, "")
  );
}
