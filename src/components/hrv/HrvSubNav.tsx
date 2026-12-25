"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { isMovedRoute } from "@/lib/design/moved";
import { isHrvTabActive, normalizeHrvPath } from "./hrv-nav";

/**
 * `HrvSubNav` — compact sub-navigation shared across the four `/hrv` pages.
 *
 * A horizontal row of four links. The active link keeps ink text but
 * underlines in the heart domain color (resolved via the /hrv layout's
 * data-domain scope) — see docs/DOMAIN_COLOR_SYSTEM.md.
 *
 * On a page moved to Glas og Grafit it is the segmented control from
 * DESIGN.md: one glass pill, four tabs of 44 px.
 */

const LINKS = [
  { href: "/hrv", key: "today" as const },
  { href: "/hrv/trends", key: "trends" as const },
  { href: "/hrv/insights", key: "insights" as const },
  { href: "/hrv/learn", key: "learn" as const },
];

export default function HrvSubNav() {
  const pathname = normalizeHrvPath(usePathname());
  const t = useTranslations("Hrv.subNav");
  const seg = isMovedRoute(pathname);

  return (
    <nav
      aria-label={t("aria")}
      className={seg ? "seg glass glass-pill max-md:-mx-1.5 md:max-w-md" : "flex flex-wrap items-center gap-x-5 text-meta"}
    >
      {LINKS.map((link) => {
        const active = isHrvTabActive(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            prefetch
            aria-current={active ? "page" : undefined}
            data-hrv-tab={link.key}
            className={
              seg
                ? "seg-tab h-full w-full min-w-0"
                : cn(
                    "inline-flex min-h-11 items-center transition-colors duration-200 ease-out",
                    active
                      ? "text-fg underline underline-offset-4 decoration-2 decoration-domain"
                      : "text-fg-dim hover:text-fg",
                  )
            }
          >
            {t(link.key)}
          </Link>
        );
      })}
    </nav>
  );
}
