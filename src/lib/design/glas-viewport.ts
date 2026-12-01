import type { Viewport } from "next";
import { getSession } from "@/lib/auth";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import { youthClaimsFor } from "@/lib/youth/account";

// Glas og Grafit (DESIGN.md): browserens chrome har fladens farve og følger
// telefonens lys/mørk-indstilling.
const GLAS_VIEWPORT: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#CDCED3" },
    { media: "(prefers-color-scheme: dark)", color: "#000101" },
  ],
};

/**
 * `generateViewport` for a page moved to Glas og Grafit. MakeIt Ung is
 * still Nord (AppShell), so a young account keeps the layout's light chrome.
 */
export async function glasViewport(): Promise<Viewport> {
  const member = await getSession();
  const youth = member && SUPABASE_ENABLED ? await youthClaimsFor(member.id) : null;
  return youth ? {} : GLAS_VIEWPORT;
}
