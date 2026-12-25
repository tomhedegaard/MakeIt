// src/lib/design/glas-theme.test.ts
// Gate for Glas og Grafit (DESIGN.md). Nord holdes af nord-theme.test.ts,
// indtil hver flade er flyttet.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "./contrast";
import { readThemeTokens } from "./theme-tokens";

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
const layout = readFileSync(new URL("../../app/layout.tsx", import.meta.url), "utf8");
const card = readFileSync(new URL("../../components/ui/Card.tsx", import.meta.url), "utf8");

// Grafit står to gange: når telefonen er mørk, og når et scope tvinger den.
// `data-lys` holder et scope lyst, også når telefonen er mørk (landingen).
const AUTO = '[data-theme="glas"]:not([data-lys])';
const autoBlock =
  css.match(/@media \(prefers-color-scheme: dark\) \{\n  \[data-theme="glas"\]:not\(\[data-lys\]\),[\s\S]*?\n\}\n/)?.[0] ?? "";
const forcedBlock =
  css.match(/\n\[data-theme="grafit"\],\nhtml:has\(\.theme-root\[data-theme="grafit"\]\) \{[\s\S]*?\n\}/)?.[0] ?? "";

const glas = readThemeTokens(css.replace(autoBlock, ""), '[data-theme="glas"]');
const grafit = readThemeTokens(css, '[data-theme="grafit"]');
const nord = readThemeTokens(css, '[data-theme="nord"]');

// DESIGN.md, Lys: det værste, der kan ligge under fri tekst.
const WORST = { glas: "#B1B3BB", grafit: "#191C1E" } as const;
const MODES = [
  ["glas", glas, WORST.glas],
  ["grafit", grafit, WORST.grafit],
] as const;

const TEXT = ["--fg", "--fg-body", "--fg-dim", "--fg-faint", "--signal-ink"] as const;
const SOLID = ["--bg", "--bg-2", "--bg-3"] as const;
const GRAPHIC = ["--heart", "--food", "--body", "--mind", "--mind-energy", "--mind-stress", "--mind-focus"] as const;
const STATUS = ["--ok", "--warn", "--danger"] as const;

describe.each(MODES)("%s token gate (DESIGN.md, Colors)", (_name, theme, worst) => {
  it.each(TEXT)("%s reaches AA (4.5:1) on the worst flade and every solid surface", (text) => {
    for (const s of [worst, ...SOLID.map((k) => theme[k])]) {
      expect(contrastRatio(theme[text], s)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("button text reaches AA on the signal fill", () => {
    expect(contrastRatio(theme["--on-signal"], theme["--signal"])).toBeGreaterThanOrEqual(4.5);
  });

  // The Dot Rule: domænefarver er prikker og data, aldrig tekst, så
  // kravet er 3:1 som grafik, ikke 4,5:1.
  it.each(GRAPHIC)("%s reaches 3:1 as a graphic on the worst flade, --bg and --bg-2", (g) => {
    for (const s of [worst, theme["--bg"], theme["--bg-2"]]) {
      expect(contrastRatio(theme[g], s)).toBeGreaterThanOrEqual(3);
    }
  });

  // Status står kun på kort og i alerts, aldrig frit på fladen.
  it.each(STATUS)("%s reaches AA on a solid card (--bg-2, --bg-3)", (t) => {
    for (const s of ["--bg-2", "--bg-3"] as const) {
      expect(contrastRatio(theme[t], theme[s])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("answers every token Nord has, so no existing class resolves to nothing", () => {
    for (const t of Object.keys(nord)) expect(theme[t], t).toBeDefined();
  });
});

describe("Glas og Grafit structure (DESIGN.md)", () => {
  it("keeps the two Grafit blocks identical, so dark-by-phone and dark-by-scope cannot drift", () => {
    const auto = readThemeTokens(autoBlock, AUTO);
    const forced = readThemeTokens(forcedBlock, '[data-theme="grafit"]');
    expect(Object.keys(auto).length).toBeGreaterThan(40);
    expect(auto).toEqual(forced);
    expect(autoBlock).toMatch(/color-scheme: dark/);
    expect(forcedBlock).toMatch(/color-scheme: dark/);
  });

  it("has the same tokens in both modes: only the light changes", () => {
    expect(Object.keys(glas).sort()).toEqual(Object.keys(grafit).sort());
  });

  it("shares ONE form block: font, corners and scale are the same in both modes", () => {
    for (const theme of [glas, grafit]) {
      expect(theme["--font-ui"]).toBe("var(--font-glas-stack)");
      expect(theme["--r-control"]).toBe("999px");
      expect(theme["--r-card"]).toBe("30px");
      expect(theme["--r-tile"]).toBe("22px");
      expect(theme["--ts-hero"]).toBe("4.5rem");
      expect(theme["--ts-title"]).toBe("2.625rem");
      expect(theme["--ts-section"]).toBe("1.5rem");
    }
  });

  it("makes Nord restate every form token, so a Nord scope inside Glas inherits nothing", () => {
    // --on-signal findes kun i Glas og Grafit; Nords knap bruger --bg.
    for (const t of Object.keys(glas).filter((k) => k !== "--on-signal")) expect(nord[t], t).toBeDefined();
  });

  it("lifts both to <html>, and orders Glas, Grafit, Nord nat so the darkest scope wins there", () => {
    const at = (s: string) => css.indexOf(s);
    expect(at('html:has(.theme-root[data-theme="glas"])')).toBeGreaterThan(at('[data-theme="nord"] {'));
    expect(at('html:has(.theme-root[data-theme="grafit"])')).toBeGreaterThan(css.lastIndexOf("@media (prefers-color-scheme: dark)"));
    expect(at('html:has(.theme-root[data-theme="nat"])')).toBeGreaterThan(at('html:has(.theme-root[data-theme="grafit"])'));
  });

  it("has no mos: the signal is ink in Glas and warm light in Grafit", () => {
    expect(glas["--signal"]).toBe(glas["--fg"]);
    expect(grafit["--signal"]).toBe("#F4ECDD");
    expect(JSON.stringify([glas, grafit])).not.toContain("#2E4A3B");
  });

  it("loads Instrument Sans as the one voice, next to Nord's", () => {
    expect(layout).toMatch(/Instrument_Sans\(\{\s*variable: "--font-glas-stack"/);
    expect(css).toMatch(/--font-sans:\s*var\(--font-ui\)/);
  });
});

describe("named rules (DESIGN.md)", () => {
  it("The Glass Rule: blur comes from .glass and nowhere else", () => {
    const blurs = [...css.matchAll(/^\s*(?:-webkit-)?backdrop-filter:\s*([^;]+);/gm)].map((m) => m[1].trim());
    expect(blurs.filter((v) => v !== "none")).toEqual(["var(--card-blur, none)", "var(--card-blur, none)"]);
  });

  it("The Solid Fallback Rule: .glass reads as card-solid without blur, with less transparency and with more contrast", () => {
    expect(css).toMatch(/@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{\s*\.glass \{ background: var\(--card-solid\); \}/);
    expect(css).toMatch(
      /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\) \{\s*\.glass \{\s*background: var\(--card-solid\);\s*-webkit-backdrop-filter: none;\s*backdrop-filter: none;/,
    );
    expect(css).toMatch(/@media \(prefers-contrast: more\) \{\s*\.glass \{ border-color: var\(--line-bright\); \}/);
    expect(glas["--card-solid"]).toBe("#E6E6E9");
    expect(grafit["--card-solid"]).toBe("#0D0F11");
    // In Nord a .glass is the flat white card: the same as .surface-2.
    expect(nord["--card"]).toBe("initial");
    expect(nord["--card-solid"]).toBe("var(--bg)");
  });

  it("The Lit Numbers Rule: glow is a token, off in Glas and Nord, on in Grafit", () => {
    expect(glas["--num-glow"]).toBe("none");
    expect(nord["--num-glow"]).toBe("none");
    expect(grafit["--num-glow"]).toMatch(/^0 0 26px rgba/);
    const shadows = [...css.matchAll(/text-shadow:\s*([^;]+);/g)].map((m) => m[1].trim());
    expect(shadows).toEqual(["var(--num-glow)"]);
  });

  it("The Dot Rule: the domain kicker is dim text with a dot, and Nord keeps its coloured kicker", () => {
    expect(glas["--kicker-domain"]).toBe("var(--fg-dim)");
    expect(glas["--kicker-dot"]).toBe('""');
    expect(nord["--kicker-domain"]).toBe("initial");
    expect(nord["--kicker-dot"]).toBe("none");
  });

  it("The figure: one image baked in two lights, chosen by a token, with no blend or filter", () => {
    expect(glas["--fig-img"]).toBe('url("/figur/figur-glas.webp")');
    expect(grafit["--fig-img"]).toBe('url("/figur/figur-grafit.webp")');
    expect(nord["--fig-img"]).toBe("initial");
    for (const f of ["figur-glas.webp", "figur-grafit.webp"]) {
      expect(statSync(new URL(`../../../public/figur/${f}`, import.meta.url)).size).toBeLessThan(80_000);
    }
    // Blending across layers is unreliable in the iOS WebView; the bake replaces it.
    expect(css).not.toMatch(/mix-blend-mode/);
  });

  it("gives the shared Card the scoped corner", () => {
    expect(card).toContain("rounded-card");
    expect(css).toMatch(/--radius-card:\s*var\(--r-card\)/);
  });
});

// The Glass Rule: højst seks slørede flader er synlige på én gang. Hver fil,
// der bruger .glass, står her med det højeste antal, den kan tegne, under
// den skærm, den hører til. En ny sløret flade skal derfor skrives ind, og
// skærmens sum må ikke komme over seks.
const BLUR_BUDGET: Record<string, Record<string, number>> = {
  "/dashboard": {
    "app/(app)/dashboard/page.tsx": 1, // sessionskortet
    "components/dashboard/MorningSignal.tsx": 4, // Hjerte, Mad, Sind og vægt, når den er slået til
    "components/app/MobileTabBar.tsx": 1, // fanebjælken
  },
  "/hrv": {
    "components/hrv/HrvSubNav.tsx": 1, // det segmenterede valg
    "components/hrv/HrvBandHero.tsx": 1, // målerens skive
    "components/hrv/HrvTodayDetail.tsx": 1, // 14 nætter
    "components/app/MobileTabBar.tsx": 1,
  },
  "/nutrition": {
    "app/(app)/nutrition/page.tsx": 1, // dagens indtag og vejning
    "components/app/MobileTabBar.tsx": 1,
  },
  "/community": {
    "app/(app)/community/page.tsx": 1, // månedens udfordring
    "components/app/MobileTabBar.tsx": 1,
  },
  "/coaching": {
    "app/(app)/coaching/page.tsx": 1, // det aktive program
    "components/app/MobileTabBar.tsx": 1,
  },
  // Passet (Grafit). Den levende session og forhåndsvisningen vises aldrig sammen.
  "/session": {
    "app/(app)/session/[id]/SessionClient.tsx": 3, // topbjælke, dagens mål, bundbjælke
  },
  "/session (planlagt)": {
    "app/(app)/session/[id]/SessionPreview.tsx": 2, // topbjælke og bundbjælke
  },
  "/session (uafsluttet)": {
    "app/(app)/session/[id]/StaleSessionGate.tsx": 1, // topbjælke
  },
  "/reps": {
    "app/(app)/reps/page.tsx": 1, // saldoen
    "components/app/MobileTabBar.tsx": 1,
  },
  "/ (landing)": {
    "components/marketing/landing/LandingNav.tsx": 1, // menuen
  },
  "/login": {
    "app/login/page.tsx": 1, // det segmenterede valg
  },
  "/onboarding": {
    "app/onboarding/OnboardingClient.tsx": 2, // topbjælke og bundbjælke
  },
  "/glas": {
    "app/glas/page.tsx": 4, // kortet og tre fliser
  },
};

describe("blur budget (DESIGN.md, The Glass Rule)", () => {
  const SRC = fileURLToPath(new URL("../../", import.meta.url));
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const p = join(dir, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  // The word "glass" inside a string of class names, not the prop of the same name.
  const GLASS_CLASS = /["'`][\w\s:.\/\-[\]()%!]*(?<![\w-])glass(?![\w-])[\w\s:.\/\-[\]()%!]*["'`]/;
  const users = walk(SRC)
    .filter((p) => /\.tsx$/.test(p) && !/\.test\./.test(p))
    .filter((p) => GLASS_CLASS.test(readFileSync(p, "utf8")))
    .map((p) => relative(SRC, p));
  const listed = Object.values(BLUR_BUDGET).flatMap((files) => Object.keys(files));

  it("lists every file that draws glass", () => {
    expect(users.sort()).toEqual([...new Set(listed)].sort());
  });

  it.each(Object.entries(BLUR_BUDGET))("%s shows at most six blurred surfaces", (_screen, files) => {
    expect(Object.values(files).reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(6);
  });

  it("catches what it is meant to catch (self-test)", () => {
    expect('className="glass overflow-hidden"').toMatch(GLASS_CLASS);
    expect('"tabbar-row glass glass-pill"').toMatch(GLASS_CLASS);
    expect("<AdaptiveReasonStrip model={m} copy={c} glass />").not.toMatch(GLASS_CLASS);
    expect('cn("group hairline", glass ? "border-b" : "border-t")').not.toMatch(GLASS_CLASS);
  });
});
