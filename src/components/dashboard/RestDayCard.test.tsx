import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import EmptyState from "@/components/ui/EmptyState";
import RestDayCard from "./RestDayCard";

describe("dashboard today hero on rest and first-run", () => {
  it("shows the active program, rest day, and a coaching link", () => {
    const html = renderToStaticMarkup(
      <RestDayCard
        ariaLabel="Dagens session"
        eyebrow="PR-Block · Uge 1 af 12"
        title="Hviledag"
        body="Ingen planlagt session i dag."
        actionHref="/coaching"
        actionLabel="Se program →"
      />,
    );
    expect(html).toContain("data-today-rest");
    expect(html).toContain("PR-Block");
    expect(html).toContain("Uge 1 af 12");
    expect(html).toContain("Hviledag");
    expect(html).toMatch(/<h2 class="font-display text-section">Hviledag<\/h2>/);
    expect(html).toContain("Ingen planlagt session i dag.");
    expect(html).toContain('href="/coaching"');
    expect(html).toContain("Se program →");
    expect(html).not.toContain("Vælg program");
    expect(html).not.toContain("Intet pas endnu");
  });

  it("keeps Intet pas endnu and Vælg program when no program is active", () => {
    const html = renderToStaticMarkup(
      <EmptyState
        title="Intet pas endnu"
        body="Når du vælger et program, lander dagens session her. Ingen demo-pas."
        actionHref="/coaching"
        actionLabel="Vælg program →"
        data-today-empty=""
      />,
    );
    expect(html).toContain("Intet pas endnu");
    expect(html).toContain("Vælg program →");
    expect(html).toContain('href="/coaching"');
    expect(html).not.toContain("data-today-rest");
    expect(html).not.toContain("Hviledag");
  });
});
