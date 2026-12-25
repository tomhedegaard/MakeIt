/**
 * Deterministic HQ meal estimate for demo mode (no Anthropic key).
 *
 * Same shapes as the Claude wrapper so the sheet, portion stepper and
 * approve step can be tried without a backend. Numbers come from a
 * small Danish/English lexicon; unknown text becomes one generic plate.
 * Never used when Supabase is connected — missing keys then fall back
 * to the manual kcal + protein fields (spec A.1).
 */
import {
  finalizeEstimate,
  type EstimateItem,
  type IdentifyResult,
  type MealEstimate,
} from "./nutrition-estimate";

export type DemoMealInput = {
  photo?: { base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" } | null;
  text?: string | null;
};

export type DemoMealAnswer = { prompt: string; answer: string };

type Lexeme = {
  keys: string[];
  item: EstimateItem;
};

const LEXICON: Lexeme[] = [
  { keys: ["æg", "egg", "eggs"], item: { name: "æg", grams: 60, kcal: 78, proteinG: 7, carbsG: 0, fatG: 5 } },
  { keys: ["rugbrød", "rye"], item: { name: "rugbrød", grams: 50, kcal: 110, proteinG: 4, carbsG: 20, fatG: 1 } },
  { keys: ["havregryn", "oats", "oatmeal"], item: { name: "havregryn", grams: 40, kcal: 150, proteinG: 5, carbsG: 27, fatG: 3 } },
  { keys: ["skyr"], item: { name: "skyr", grams: 150, kcal: 90, proteinG: 16, carbsG: 6, fatG: 0 } },
  { keys: ["hytteost", "cottage"], item: { name: "hytteost", grams: 100, kcal: 98, proteinG: 12, carbsG: 3, fatG: 4 } },
  { keys: ["kylling", "chicken"], item: { name: "kylling", grams: 120, kcal: 198, proteinG: 37, carbsG: 0, fatG: 4 } },
  { keys: ["laks", "salmon"], item: { name: "laks", grams: 120, kcal: 250, proteinG: 25, carbsG: 0, fatG: 16 } },
  { keys: ["kartoffel", "kartofler", "potato"], item: { name: "kartofler", grams: 200, kcal: 154, proteinG: 4, carbsG: 34, fatG: 0 } },
  { keys: ["ris", "rice"], item: { name: "ris", grams: 150, kcal: 195, proteinG: 4, carbsG: 43, fatG: 0 } },
  { keys: ["pasta"], item: { name: "pasta", grams: 180, kcal: 280, proteinG: 10, carbsG: 56, fatG: 2 } },
  { keys: ["avocado"], item: { name: "avocado", grams: 70, kcal: 112, proteinG: 1, carbsG: 6, fatG: 10 } },
  { keys: ["banan", "banana"], item: { name: "banan", grams: 120, kcal: 107, proteinG: 1, carbsG: 27, fatG: 0 } },
  { keys: ["mælk", "milk"], item: { name: "mælk", grams: 200, kcal: 92, proteinG: 7, carbsG: 10, fatG: 3 } },
  { keys: ["kaffe", "coffee"], item: { name: "kaffe", grams: 200, kcal: 2, proteinG: 0, carbsG: 0, fatG: 0 } },
  { keys: ["smør", "butter"], item: { name: "smør", grams: 10, kcal: 74, proteinG: 0, carbsG: 0, fatG: 8 } },
  { keys: ["olie", "oil", "olivenolie"], item: { name: "olie", grams: 10, kcal: 88, proteinG: 0, carbsG: 0, fatG: 10 } },
  { keys: ["burger"], item: { name: "burger", grams: 220, kcal: 540, proteinG: 25, carbsG: 40, fatG: 30 } },
  { keys: ["pizza"], item: { name: "pizza", grams: 250, kcal: 620, proteinG: 24, carbsG: 70, fatG: 26 } },
];

const PHOTO_PLATE: EstimateItem[] = [
  { name: "kylling", grams: 120, kcal: 198, proteinG: 37, carbsG: 0, fatG: 4 },
  { name: "kartofler", grams: 200, kcal: 154, proteinG: 4, carbsG: 34, fatG: 0 },
  { name: "grønt", grams: 80, kcal: 28, proteinG: 2, carbsG: 5, fatG: 0 },
  { name: "olie", grams: 8, kcal: 71, proteinG: 0, carbsG: 0, fatG: 8 },
];

function fold(s: string): string {
  return s.toLowerCase();
}

function mentions(text: string, keys: string[]): boolean {
  const hay = fold(text);
  return keys.some((k) => hay.includes(k));
}

function noFood(input: DemoMealInput): boolean {
  const text = fold(input.text ?? "");
  return /\b(ingen mad|no food|ikke mad|nothing edible)\b/.test(text);
}

function wantsSauceQuestion(input: DemoMealInput): boolean {
  const text = fold(input.text ?? "");
  return Boolean(input.photo) && /\b(sovs|sauce)\b/.test(text);
}

function countHint(text: string, keys: string[]): number {
  const hay = fold(text);
  for (const key of keys) {
    const re = new RegExp(`(\\d+)\\s*${key}`);
    const m = hay.match(re);
    if (m) return Math.min(8, Math.max(1, Number(m[1])));
  }
  return 1;
}

function itemsFromText(text: string): EstimateItem[] {
  const found: EstimateItem[] = [];
  for (const lex of LEXICON) {
    if (!mentions(text, lex.keys)) continue;
    const n = countHint(text, lex.keys);
    found.push({
      ...lex.item,
      grams: lex.item.grams * n,
      kcal: lex.item.kcal * n,
      proteinG: lex.item.proteinG * n,
      carbsG: lex.item.carbsG * n,
      fatG: lex.item.fatG * n,
    });
  }
  if (found.length > 0) return found.slice(0, 15);
  const label = text.trim().slice(0, 40) || "måltid";
  return [{ name: label, grams: 350, kcal: 520, proteinG: 28, carbsG: 48, fatG: 22 }];
}

function applyAnswers(items: EstimateItem[], answers: DemoMealAnswer[]): EstimateItem[] {
  const sauce = answers.find((a) => /sovs|sauce/i.test(a.prompt) || /sovs|sauce/i.test(a.answer));
  if (!sauce) return items;
  const name = sauce.answer.trim().slice(0, 40) || "sovs";
  return [...items, { name, grams: 30, kcal: 45, proteinG: 1, carbsG: 6, fatG: 2 }];
}

function rangeFor(kcal: number, confidence: "high" | "medium" | "low") {
  const pct = confidence === "high" ? 0.15 : confidence === "medium" ? 0.25 : 0.4;
  return { low: Math.max(0, Math.round(kcal * (1 - pct))), high: Math.round(kcal * (1 + pct)) };
}

export function demoIdentifyMeal(input: DemoMealInput): IdentifyResult {
  if (noFood(input) || (!input.photo && !input.text?.trim())) {
    return { foodVisible: false, questions: [] };
  }
  if (wantsSauceQuestion(input)) {
    return {
      foodVisible: true,
      questions: [
        {
          id: "1",
          prompt: "Hvad er sovsen?",
          options: ["Brun sovs", "Soyasauce", "Dressing"],
          box: { x: 0.55, y: 0.15, w: 0.28, h: 0.22 },
          where: "øverst til højre",
        },
      ],
    };
  }
  return { foodVisible: true, questions: [] };
}

export function demoEstimateMeal(input: DemoMealInput, answers: DemoMealAnswer[]): MealEstimate | null {
  if (noFood(input)) return null;
  const text = input.text?.trim() ?? "";
  let items = text ? itemsFromText(text) : PHOTO_PLATE.map((i) => ({ ...i }));
  items = applyAnswers(items, answers);
  const kcal = items.reduce((s, i) => s + i.kcal, 0);
  const confidence = text && items[0]?.name !== text.slice(0, 40) ? "medium" : input.photo ? "low" : "medium";
  const raw = {
    assumption: text
      ? `Estimeret ud fra teksten: ${text.slice(0, 80)}.`
      : "Estimeret som en standard tallerken med kylling, kartofler og grønt, ca. 400 g.",
    confidence,
    confidenceReason: input.photo
      ? "Demo-estimat: portionen er ikke vejet."
      : "Demo-estimat ud fra den skrevne beskrivelse.",
    items,
    kcalRange: rangeFor(kcal, confidence),
  } as const;
  return finalizeEstimate({
    ...raw,
    items: items.map((i) => ({ ...i })),
    kcalRange: { ...raw.kcalRange },
  });
}
