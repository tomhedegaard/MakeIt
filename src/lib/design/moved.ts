/**
 * Flader, der er flyttet til Glas og Grafit (DESIGN.md). AppShell giver
 * dem scopet og den svævende fanebjælke; alle andre ruter er stadig Nord.
 * Føj en rute til listen, når dens skærm er bygget i begge tilstande.
 */
const MOVED = [
  "/dashboard",
  // Hele HRV-afsnittet deler det segmenterede valg, så det flytter samlet.
  "/hrv",
  "/hrv/trends",
  "/hrv/insights",
  "/hrv/learn",
  "/hrv/learn/adaptive",
] as const;

export function isMovedRoute(pathname: string | null | undefined): boolean {
  return MOVED.some((route) => pathname === route);
}
