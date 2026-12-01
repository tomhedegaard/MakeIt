/**
 * Flader, der er flyttet til Glas og Grafit (DESIGN.md). AppShell giver
 * dem scopet og den svævende fanebjælke; alle andre ruter er stadig Nord.
 * Føj en rute til listen, når dens skærm er bygget i begge tilstande.
 *
 * MakeIt Ung bliver i Nord (AppShell). Sider, som Ung også kan åbne
 * (Træn, program, øvelser, Mind, Mig, indstillinger), bruger derfor kun klasser, der er ens
 * i Nord.
 */
const ROUTES = [
  "/dashboard", "/coaching", "/community",
  // Menu-siderne
  "/profile", "/settings", "/reps", "/science", "/messages",
] as const;

/** Hele afsnit: ruten selv og alt under den. */
const SECTIONS = ["/nutrition", "/hrv", "/mind", "/buddy", "/program", "/train"] as const;

export function isMovedRoute(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return (
    ROUTES.some((route) => pathname === route) ||
    SECTIONS.some((section) => pathname === section || pathname.startsWith(`${section}/`))
  );
}
