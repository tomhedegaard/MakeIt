// src/app/(app)/theme-scope.test.ts
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const layout = readFileSync(new URL("./layout.tsx", import.meta.url), "utf8");
const session = readFileSync(new URL("./session/[id]/page.tsx", import.meta.url), "utf8");
const sessionLoading = readFileSync(new URL("./session/[id]/loading.tsx", import.meta.url), "utf8");
const appLoading = readFileSync(new URL("./loading.tsx", import.meta.url), "utf8");
const loadingTheme = readFileSync(new URL("../../components/app/LoadingTheme.tsx", import.meta.url), "utf8");
const viewports = readFileSync(new URL("../../lib/design/glas-viewport.ts", import.meta.url), "utf8");

describe("app theme scopes (spec §2, §6)", () => {
  it("gives the Nord wrapper a definite mobile height so the tab bar stays pinned", () => {
    // flex-1 (basis 0) in the auto-height body let the wrapper grow to
    // content height, pushing the tab bar below the fold.
    const cls = layout.match(/<ThemeScope theme="nord" className="([^"]+)"/)?.[1] ?? "";
    expect(cls.split(" ")).toEqual(expect.arrayContaining(["h-dvh", "lg:h-auto", "lg:min-h-dvh", "lg:flex-1"]));
    // Desktop keeps growing with content (sticky sidebar, page scroll).
    expect(cls.split(" ")).not.toContain("flex-1");
  });

  it("runs the member app in Nord lys with a light browser chrome", () => {
    expect(layout).toContain('<ThemeScope theme="nord"');
    expect(layout).toMatch(/export const viewport[\s\S]*?themeColor: "#FFFFFF"/);
  });

  // DESIGN.md: passet er altid mørkt. Grafit for alle andre end MakeIt Ung,
  // som stadig er Nord og beholder Nat.
  it("keeps the live session dark: Grafit, and Nat for MakeIt Ung, with a matching browser chrome", () => {
    expect(session).toContain('<ThemeScope theme={youth ? "nat" : "grafit"}');
    expect(session).toContain("export const generateViewport = sessionViewport;");
    expect(viewports).toMatch(/themeColor: youth \? "#111111" : "#000101", colorScheme: "dark"/);
  });

  // Next merges metadata shallowly: a segment's appleWebApp replaces the
  // root object wholesale, so capable + title must be restated.
  it("gives the iOS PWA dark status text on Nord lys and light text in the session", () => {
    expect(layout).toMatch(
      /export const metadata[\s\S]*?appleWebApp: \{[^}]*capable: true[^}]*statusBarStyle: "default"[^}]*title: COMPANY\.name/,
    );
    expect(session).toMatch(
      /export const metadata[\s\S]*?appleWebApp: \{[^}]*capable: true[^}]*statusBarStyle: "black-translucent"[^}]*title: COMPANY\.name/,
    );
  });

  // Ung ser passet i Nat. Bjælkerne er .glass, som i Nord er en fast flade
  // med én linje; resten af det, der kun findes i Grafit, står bag flaget.
  it("leaves MakeIt Ung's session as it was in Nord", () => {
    const client = readFileSync(new URL("./session/[id]/SessionClient.tsx", import.meta.url), "utf8");
    const preview = readFileSync(new URL("./session/[id]/SessionPreview.tsx", import.meta.url), "utf8");
    const css = readFileSync(new URL("../globals.css", import.meta.url), "utf8");
    expect(client).toContain("const grafit = !youth;");
    expect(client).toContain('!grafit && "bg-bg"');
    expect(client).toContain('"grid grid-cols-3 gap-px bg-line border hairline overflow-hidden *:bg-bg-2 *:p-4 *:text-center"');
    expect(preview).toContain('youth && "bg-bg"');
    expect(css).toMatch(/\.glass-bar \{ --glass-r: 0; border-width: 0 0 1px; box-shadow: none; \}/);
    expect(css).toMatch(/\.glass-bar-bottom \{ border-width: 1px 0 0; \}/);
  });

  // No light flash before the dark session: the session's own boundary is
  // Nat, and the (app) boundary (the first one a dynamic prefetch reaches)
  // turns Nat on /session too. Both share one skeleton.
  it("shows the loading skeleton dark on /session", () => {
    expect(sessionLoading).toContain("<LoadingTheme");
    expect(loadingTheme).toContain('<ThemeScope theme={youth ? "nat" : "grafit"} className="min-h-dvh">');
    expect(sessionLoading).toContain("<AppLoadingSkeleton");
    expect(appLoading).toContain("<AppLoadingSkeleton");
    expect(appLoading).toContain("<LoadingTheme");
  });
  it("keeps html/body at auto height so the desktop shell grows with content", () => {
    const css = readFileSync(new URL("../globals.css", import.meta.url), "utf8");
    const root = readFileSync(new URL("../layout.tsx", import.meta.url), "utf8");
    expect(css).not.toMatch(/html,\s*body\s*\{\s*height:\s*100%/);
    expect(root).not.toMatch(/className=\{`[^`]*\bh-full\b/);
  });
});
