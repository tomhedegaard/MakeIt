import { intlLocaleTag } from "@/i18n/config";

/** "7. september" / "7 September" for a YYYY-MM-DD session date. */
export function formatSessionDate(iso: string, locale: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return iso;
  return date.toLocaleDateString(intlLocaleTag(locale), {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** "21.–27. december" or "29. december – 4. januar" for a Mon–Sun strip. */
export function formatWeekRange(
  startIso: string,
  endIso: string,
  locale: string,
): string {
  const tag = intlLocaleTag(locale);
  const start = new Date(`${startIso}T00:00:00Z`);
  const end = new Date(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
    return `${startIso} – ${endIso}`;
  }
  const sameMonth =
    start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCFullYear() === end.getUTCFullYear();
  if (sameMonth) {
    const month = end.toLocaleDateString(tag, { month: "long", timeZone: "UTC" });
    return `${start.getUTCDate()}.–${end.getUTCDate()}. ${month}`;
  }
  const startLabel = start.toLocaleDateString(tag, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const endLabel = end.toLocaleDateString(tag, {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  return `${startLabel} – ${endLabel}`;
}
