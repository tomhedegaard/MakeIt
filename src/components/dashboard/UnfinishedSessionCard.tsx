import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import type { TodayCard } from "@/lib/data/dashboard";
import { formatSessionDate } from "@/lib/dates/format-session-date";
import { normalizeDayLabel } from "@/lib/dashboard/week-strip";

/**
 * Honest leftover: an unfinished pas from a previous day, labelled
 * with that date. Resume opens the logged session; it is never
 * presented as a brand-new workout for today.
 */
export default async function UnfinishedSessionCard({
  session,
}: {
  session: TodayCard;
}) {
  const t = await getTranslations("Dashboard.unfinished");
  const locale = await getLocale();
  const dateLabel = session.scheduledFor
    ? formatSessionDate(session.scheduledFor, locale)
    : t("unknownDate");

  return (
    <section
      data-dashboard="unfinished"
      aria-label={t("ariaLabel")}
      className="surface-2 card-bleed px-5 py-4 max-md:-mx-1.5"
    >
      <div className="eyebrow mb-1">{t("eyebrow")}</div>
      <div className="font-display text-card">
        {normalizeDayLabel(session.dayLabel || session.title)}
      </div>
      <p className="mt-1 text-meta text-fg-dim">
        {t("body", { date: dateLabel })}
      </p>
      <div className="mt-3">
        <Link href={`/session/${session.id}`} className="btn btn-sm">
          {t("resume")}
        </Link>
      </div>
    </section>
  );
}
