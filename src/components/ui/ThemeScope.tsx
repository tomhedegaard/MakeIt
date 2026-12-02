// src/components/ui/ThemeScope.tsx
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Theme = "nord" | "nat" | "glas" | "grafit";

/**
 * The only way to switch a surface's theme (Nord, spec 2026-09-26 §3).
 * Nord lys sits on `:root`, so a "nord" scope only restates the default;
 * a "nat" scope is lifted to <html> via :has(), so the page background
 * and root-level UI follow it. Page/layout level ONLY: a Nat scope
 * anywhere on a light page turns the whole page dark. For a dark
 * fortællebånd inside a light page use a plain `data-theme="nat"`
 * wrapper without `.theme-root`. Server component.
 *
 * Glas og Grafit (DESIGN.md) er det nye system: "glas" følger telefonens
 * lys/mørk-indstilling, "grafit" er altid mørk (passet). Begge løftes
 * til <html> som Nat.
 */
export default function ThemeScope({
  theme,
  lys = false,
  className,
  children,
}: {
  theme: Theme;
  /** Glas only: stay light when the phone is dark (the landing). */
  lys?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div data-theme={theme} data-lys={lys ? "" : undefined} className={cn("theme-root", className)}>
      {children}
    </div>
  );
}
