import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ThemeScope from "./ThemeScope";

describe("ThemeScope", () => {
  it("marks its subtree with the theme and the theme-root hook", () => {
    const html = renderToStaticMarkup(<ThemeScope theme="nord">x</ThemeScope>);
    expect(html).toBe('<div data-theme="nord" class="theme-root">x</div>');
  });

  it.each(["glas", "grafit"] as const)("scopes a moved surface as %s", (theme) => {
    const html = renderToStaticMarkup(<ThemeScope theme={theme}>x</ThemeScope>);
    expect(html).toBe(`<div data-theme="${theme}" class="theme-root">x</div>`);
  });

  it("merges layout classes", () => {
    const html = renderToStaticMarkup(
      <ThemeScope theme="nat" className="flex-1 flex flex-col">
        x
      </ThemeScope>,
    );
    expect(html).toContain('data-theme="nat"');
    expect(html).toContain('class="theme-root flex-1 flex flex-col"');
  });
});
