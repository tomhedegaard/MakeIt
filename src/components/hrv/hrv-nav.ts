/** Strip query/hash and a trailing slash so tab matching stays stable. */
export function normalizeHrvPath(pathname: string | null | undefined): string {
  if (!pathname) return "";
  const bare = pathname.split(/[?#]/, 1)[0] ?? pathname;
  if (bare.length > 1 && bare.endsWith("/")) return bare.slice(0, -1);
  return bare;
}

/**
 * `/hrv` is exact. Nested routes (`/hrv/learn/adaptive`) keep the
 * parent tab (`/hrv/learn`) active.
 */
export function isHrvTabActive(
  pathname: string | null | undefined,
  href: string,
): boolean {
  const path = normalizeHrvPath(pathname);
  if (!path) return false;
  if (href === "/hrv") return path === "/hrv";
  return path === href || path.startsWith(`${href}/`);
}
