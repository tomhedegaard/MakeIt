import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import Container from "@/components/Container";
import type { Session } from "@/lib/workout";
import { formatSessionDate } from "@/lib/dates/format-session-date";
import { normalizeDayLabel } from "@/lib/dashboard/week-strip";
import { skipSessionAction } from "./actions";
import { ChevronLeft } from "lucide-react";
import { ICON } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/**
 * A pas dated before Copenhagen today is never opened as a brand-new
 * workout. The member chooses to resume the leftover or start fresh.
 */
export default async function StaleSessionGate({
  session,
  todaySessionId,
  youth = false,
}: {
  session: Session;
  todaySessionId: string | null;
  youth?: boolean;
}) {
  const t = await getTranslations("Session.stale");
  const locale = await getLocale();
  const dateLabel = session.scheduledFor
    ? formatSessionDate(session.scheduledFor, locale)
    : t("unknownDate");

  async function startFresh() {
    "use server";
    await skipSessionAction(session.id);
    redirect(todaySessionId ? `/session/${todaySessionId}` : "/dashboard");
  }

  return (
    <div className={cn("min-h-dvh flex flex-col", youth && "bg-bg")}>
      <header className="safe-top sticky top-0 z-30 glass glass-bar">
        <div className="px-4 lg:px-6 h-14 flex items-center justify-between gap-3">
          <Link
            href="/dashboard"
            aria-label={t("back")}
            className="size-11 surface-2 rounded-control flex items-center justify-center"
          >
            <ChevronLeft {...ICON} className="size-5" />
          </Link>
          <div className="flex-1 min-w-0 text-center">
            <div className="text-micro text-fg-faint">{t("eyebrow")}</div>
          </div>
          <div className="size-11" aria-hidden />
        </div>
      </header>

      <main className="flex-1 flex flex-col">
        <Container size="narrow" className="flex-1 py-6 space-y-6">
          <section className="surface-2 p-5 lg:p-7">
            <div className="eyebrow mb-2">{t("eyebrow")}</div>
            <h1 className="font-display text-title mb-2">
              {normalizeDayLabel(session.dayLabel)}
            </h1>
            <p className="text-fg-dim text-copy">
              {t("body", { date: dateLabel })}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <Link
                href={`/session/${session.id}?resume=1`}
                className="btn btn-primary"
              >
                {t("resume")}
              </Link>
              <form action={startFresh}>
                <button type="submit" className="btn w-full">
                  {t("startFresh")}
                </button>
              </form>
            </div>
          </section>
        </Container>
      </main>
    </div>
  );
}
