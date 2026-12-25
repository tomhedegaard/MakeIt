import { describe, expect, it, vi } from "vitest";

let pathname = "/hrv";

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
}));

import { render } from "@/components/marketing/test-render";
import HrvSubNav from "./HrvSubNav";

const TABS = [
  { path: "/hrv", key: "today" },
  { path: "/hrv/trends", key: "trends" },
  { path: "/hrv/insights", key: "insights" },
  { path: "/hrv/learn", key: "learn" },
] as const;

describe("HrvSubNav aria-current", () => {
  it.each(TABS)("sets aria-current=page on the active $path tab", ({ path, key }) => {
    pathname = path;
    const html = render(<HrvSubNav />);
    const current = [...html.matchAll(/<a\b[^>]*>/g)]
      .map((match) => match[0])
      .filter((tag) => tag.includes('aria-current="page"'));
    expect(current).toHaveLength(1);
    expect(current[0]).toContain(`data-hrv-tab="${key}"`);
    expect(current[0]).toContain(`href="${path}"`);
  });
});
