import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isMovedRoute } from "./moved";

const shell = readFileSync(new URL("../../components/app/AppShell.tsx", import.meta.url), "utf8");
const bar = readFileSync(new URL("../../components/app/MobileTabBar.tsx", import.meta.url), "utf8");
const today = readFileSync(new URL("../../app/(app)/dashboard/page.tsx", import.meta.url), "utf8");
const hrvLayout = readFileSync(new URL("../../app/(app)/hrv/layout.tsx", import.meta.url), "utf8");
const viewport = readFileSync(new URL("./glas-viewport.ts", import.meta.url), "utf8");

describe("moved surfaces (DESIGN.md)", () => {
  it("moves the five tabs (I dag, Træn, Mad, Mind, Crew) with HRV and buddy, and nothing else yet", () => {
    for (const p of [
      "/dashboard", "/coaching",
      "/nutrition", "/nutrition/shopping", "/nutrition/preferences", "/nutrition/setup",
      "/hrv", "/hrv/trends", "/hrv/insights", "/hrv/learn", "/hrv/learn/adaptive",
    ]) {
      expect(isMovedRoute(p)).toBe(true);
    }
    for (const p of ["/mind", "/mind/today", "/mind/sessions/box-breathing", "/community", "/buddy", "/buddy/why"]) {
      expect(isMovedRoute(p)).toBe(true);
    }
    for (const p of ["/program/STR-12", "/train", "/profile", "/messages", "/ung/mad", "/dashboard/x", "/community/x", "/mindful", "/hrvx", "/session/1", "/", null, undefined]) {
      expect(isMovedRoute(p)).toBe(false);
    }
  });

  it("lets the shell scope a moved route as Glas, so shell and page change together", () => {
    expect(shell).toMatch(/const glas = !youth && isMovedRoute\(pathname\);/);
    expect(shell).toMatch(/data-theme=\{glas \? "glas" : undefined\}/);
    expect(shell).toMatch(/glas && "theme-root"/);
  });

  it("keeps MakeIt Ung in Nord: its I dag is not drawn", () => {
    expect(shell).toContain("!youth && isMovedRoute");
    expect(viewport).toMatch(/return youth \? \{\} : GLAS_VIEWPORT;/);
  });

  it("keeps the Mind sub-navigation in Nord for a young account", () => {
    const nav = readFileSync(new URL("../../components/mind/MindSubNav.tsx", import.meta.url), "utf8");
    expect(nav).toMatch(/const glas = !useYouth\(\) && isMovedRoute\(pathname\);/);
    expect(nav).toContain("decoration-domain");
  });

  it("turns the HRV sub-navigation into the segmented control on a moved page", () => {
    const nav = readFileSync(new URL("../../components/hrv/HrvSubNav.tsx", import.meta.url), "utf8");
    const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
    expect(nav).toMatch(/const seg = isMovedRoute\(pathname\);/);
    expect(nav).toContain('seg ? "seg glass glass-pill');
    // 54 px container, 4 px padding and a 1 px edge leave 44 px tabs.
    expect(css).toMatch(/\.seg \{[^}]*height: 54px;[^}]*padding: 4px;/);
    expect(css).toMatch(/\.seg-tab \{[^}]*min-height: 44px;/);
  });

  it("floats the tab bar as one glass pill on a moved route and leaves it in flow elsewhere", () => {
    expect(shell).toContain("<MobileTabBar youth={youth} float={glas} />");
    expect(shell).toMatch(/glas \? "pb-tabbar-float" : "pb-tabbar"/);
    expect(bar).toContain('float ? "tabbar tabbar-float lg:hidden" : "tabbar relative inset-auto w-full shrink-0 lg:hidden"');
    expect(bar).toContain('float ? "tabbar-row glass glass-pill" : "tabbar-row"');
  });

  // #69: an overlaid bar once hid the last lines of long pages. A floating
  // bar is an overlay on purpose, so the scrollport must clear it:
  // 22 px offset + 66 px bar + 24 px air, plus the safe area.
  it("lets the last line scroll clear of the floating bar", () => {
    const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
    expect(css).toMatch(/inset: auto 14px calc\(22px \+ var\(--safe-bottom\)\) 14px/);
    expect(css).toMatch(/\.tabbar-float \.tabbar-row \{ min-height: 66px/);
    expect(css).toMatch(/\.pb-tabbar-float \{\s*padding-bottom: calc\(112px \+ var\(--safe-bottom\)\)/);
  });

  it("gives the browser chrome the surface colour in both modes", () => {
    expect(viewport).toMatch(/colorScheme: "light dark"/);
    expect(viewport).toMatch(/\(prefers-color-scheme: light\)", color: "#CDCED3"/);
    expect(viewport).toMatch(/\(prefers-color-scheme: dark\)", color: "#000101"/);
    expect(today).toContain("export const generateViewport = glasViewport;");
    expect(hrvLayout).toContain("export const generateViewport = glasViewport;");
  });
});
