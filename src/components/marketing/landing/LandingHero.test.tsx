import { describe, expect, it } from "vitest";
import { render } from "../test-render";
import LandingHero from "./LandingHero";

const html = render(<LandingHero />);

describe("LandingHero", () => {
  it("carries the Danish H1", () => {
    expect(html).toMatch(/<h1[^>]*>[^<]*Bygget til dem der løfter\.[^<]*<\/h1>/);
  });

  it("has exactly one primary button", () => {
    expect(html.match(/btn-primary/g)).toHaveLength(1);
  });

  it("has no eyebrow and no stats band", () => {
    expect(html).not.toContain("eyebrow");
    expect(html).not.toContain("data-stats");
  });

  it("beholder H1 og den ene sætning", () => {
    expect(html).toContain("Bygget til dem der løfter.");
    expect((html.match(/<h1/g) ?? []).length).toBe(1);
  });

  it("stands the two figures on the page as stills, one image for assistive tech, pinned only by CSS", () => {
    expect(html).toMatch(/<section[^>]*data-hero[^>]*data-pin/);
    expect(html).toMatch(/<div role="img" aria-label="To løftere i 3D under hver sin stang, en kvinde og en mand"/);
    expect(html.match(/class="hero-figure /g)).toHaveLength(2);
    expect(html).toMatch(/class="hero-figure hero-figure-kvinde /);
    expect(html).toMatch(/data-hero-plane="copy"[\s\S]*data-hero-plane="lifter"[\s\S]*data-hero-plane="doors"/);
  });

  it("opens four doors to the chapters: cards with the domain as tint and dot, Træning neutral", () => {
    for (const [href, domain] of [["#food", "food"], ["#hrv", "heart"], ["#mind", "mind"]]) {
      expect(html).toMatch(new RegExp(`<a href="${href}" data-domain="${domain}" class="pane`));
    }
    expect(html).toMatch(/<a href="#train" class="pane/);
    // The Dot Rule: a domain colour is never the door's text.
    expect(html).not.toMatch(/text-(food|heart|mind|body)\b/);
    expect(html).not.toMatch(/type="range"/);
  });
});
