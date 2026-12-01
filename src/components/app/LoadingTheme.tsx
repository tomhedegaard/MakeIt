"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import ThemeScope from "@/components/ui/ThemeScope";
import { useYouth } from "@/components/youth/YouthContext";

/**
 * The (app) loading boundary is the first one a dynamic prefetch reaches,
 * so navigating to /session can show it before the session's own
 * boundary. Turn it dark there so the session never flashes light:
 * Grafit, and Nat for MakeIt Ung (DESIGN.md).
 */
export default function LoadingTheme({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const youth = useYouth();
  if (!pathname?.startsWith("/session")) return <>{children}</>;
  return (
    <ThemeScope theme={youth ? "nat" : "grafit"} className="min-h-dvh">
      {children}
    </ThemeScope>
  );
}
