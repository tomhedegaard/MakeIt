import { glasViewport } from "@/lib/design/glas-viewport";
import { formatNumber } from "@/lib/utils";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import Container from "@/components/Container";
import LanguageSelector from "@/components/LanguageSelector";
import PageHeader from "@/components/app/PageHeader";
import Sparkline from "@/components/ui/Sparkline";
import FormCheckProgressionCard from "@/components/profile/FormCheckProgressionCard";
import { getSession } from "@/lib/auth";
import { getMyFormChecks, type MyFormCheck } from "@/lib/data/me";
import { getMyLifts, type LiftPr, type LiftStats } from "@/lib/data/lifts";
import { getActiveSubscriptions } from "@/lib/data/billing";
import { COMPANY } from "@/lib/company";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import { youthClaimsFor } from "@/lib/youth/account";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const generateViewport = glasViewport;

export default async function ProfilePage() {
  const m = (await getSession())!;
  const [formChecks, lifts, youth, subscriptions] = await Promise.all([
    // Pull a deeper history (was 8) so members can see real progression
    // over months. Volume is naturally low (Athlete = 1/month) so 50
    // is comfortable headroom even for power users.
    getMyFormChecks(m.id, 50),
    getMyLifts(m.id),
    // MakeIt Ung is still Nord and always light; everyone else follows the phone.
    SUPABASE_ENABLED ? youthClaimsFor(m.id) : null,
    // RLS + security_invoker on member_active_subscriptions (0072).
    SUPABASE_ENABLED ? getActiveSubscriptions(m.id) : null,
  ]);
  const crewSub = subscriptions?.crew ?? null;
  const oneOnOneSub = subscriptions?.one_on_one ?? null;
  const reviewed = formChecks.filter((f) => f.reviewedAt);
  const pending = formChecks.filter((f) => !f.reviewedAt);
  const recentPRs = collectRecentPRs(lifts);
  const progression = computeFormCheckProgression(formChecks);

  const t = await getTranslations("Profile");
  const locale = await getLocale();
  const dateLocale = locale === "en" ? "en-GB" : "da-DK";
  const kg = (n: number) => formatNumber(n, dateLocale);

  return (
    <>
      <PageHeader
        eyebrow={t("header.eyebrow")}
        title={`@${m.handle}`}
        subtitle={t("header.subtitle", {
          tier: m.tier,
          date: new Date(m.joinedAt).toLocaleDateString(dateLocale),
        })}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/settings" className="btn btn-sm">
              {t("header.settings")}
            </Link>
            {m.isCoach ? (
              <Link href="/coach" className="btn btn-primary btn-sm">
                {t("header.openCoachConsole")}
              </Link>
            ) : null}
          </div>
        }
      />

      <Container className="py-12 space-y-8">
        {/* Lifts — sparkline cards */}
        <section aria-label={t("lifts.ariaLabel")}>
          <div className="eyebrow mb-3">{t("lifts.title")}</div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {lifts.map((l) => (
              <article
                key={l.key}
                className="surface-2 card-bleed p-5 lift"
              >
                <div className="flex items-end justify-between mb-1">
                  <div className="eyebrow">{l.label}</div>
                  {l.delta4w != null ? (
                    <span
                      className="text-micro"
                      style={{
                        color: l.delta4w > 0 ? "var(--fg)" : "var(--fg-faint)",
                      }}
                    >
                      {t("lifts.delta", {
                        sign: l.delta4w > 0 ? "+" : "",
                        value: l.delta4w,
                      })}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-baseline gap-1.5 mb-3">
                  <span className="numeric text-title lit">
                    {l.currentE1rm != null ? l.currentE1rm : "-"}
                  </span>
                  <span className="text-fg-dim text-micro">{t("lifts.e1rmUnit")}</span>
                </div>
                <div className="text-fg/70">
                  <Sparkline data={l.history.map((h) => h.e1rm)} />
                </div>
                <div className="mt-3 text-micro text-fg-faint">
                  {l.history.length > 0
                    ? l.history.length === 1
                      ? t("lifts.weeksOne", { count: l.history.length })
                      : t("lifts.weeksOther", { count: l.history.length })
                    : t("lifts.noData")}
                </div>
              </article>
            ))}
          </div>
          <p className="mt-3 text-meta text-fg-faint">
            {t("lifts.formula")}
          </p>
        </section>

        {/* Recent PRs */}
        {recentPRs.length > 0 ? (
          <section aria-label={t("prs.ariaLabel")}>
            <div className="flex items-end justify-between mb-3">
              <div className="eyebrow">{t("prs.title")}</div>
              <span className="text-micro text-fg-faint">
                {t("prs.autoDetected")}
              </span>
            </div>
            <ul className="surface-2 card-bleed divide-y hairline overflow-hidden">
              {recentPRs.map((pr, i) => (
                <li
                  key={`${pr.date}-${pr.exerciseName}-${i}`}
                  className="px-5 py-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-0.5 text-copy"
                >
                  {/* Two lines so the lift name keeps the width at 375 px:
                      name + e1RM, then date and the set under it. */}
                  <span className="min-w-0">{pr.exerciseName}</span>
                  <span className="numeric text-right">
                    {kg(pr.e1rm)}
                    <span className="text-fg-dim text-micro ml-1">{t("prs.e1rm")}</span>
                  </span>
                  <span className="col-span-2 numeric text-micro text-fg-faint">
                    {new Date(pr.date).toLocaleDateString(dateLocale, {
                      day: "numeric",
                      month: "short",
                    })}
                    {" · "}
                    {kg(pr.weight)} × {pr.reps}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Settings + Billing */}
        <div className="grid gap-6 md:grid-cols-2">
          <section className="surface-2 card-bleed p-8">
            <div className="eyebrow mb-4">{t("settings.eyebrow")}</div>
            <ul className="space-y-3 text-copy">
              <li className="flex items-center justify-between border-b hairline pb-3">
                <span className="text-fg-dim">{t("settings.email")}</span>
                <span>{m.email ?? `${m.handle}@${COMPANY.marketingDomain}`}</span>
              </li>
              <li className="flex items-center justify-between border-b hairline pb-3">
                <span className="text-fg-dim">{t("settings.notifications")}</span>
                <span>{t("settings.notificationsValue")}</span>
              </li>
              <li className="flex items-center justify-between gap-3 border-b hairline pb-3">
                <span className="text-fg-dim">{t("settings.language")}</span>
                <LanguageSelector />
              </li>
              <li className="flex items-center justify-between">
                <span className="text-fg-dim">{t("settings.theme")}</span>
                <span>{t(youth ? "settings.themeValue" : "settings.themeValueAuto")}</span>
              </li>
            </ul>
          </section>

          <section className="surface-2 card-bleed p-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <div className="eyebrow mb-2">{t("billing.eyebrow")}</div>
                <div className="font-display text-section">{t("billing.title")}</div>
                <p className="text-meta text-fg-dim mt-1 max-w-md">
                  {t("billing.description")}
                </p>
                <p className="mt-3 text-copy" data-profile="subscription">
                  {crewSub
                    ? t("billing.crewStatus", {
                        status: t(`billing.status.${crewSub.status}`),
                      })
                    : t("billing.none")}
                </p>
                {oneOnOneSub ? (
                  <p className="mt-1 text-meta text-fg-dim">
                    {t("billing.oneOnOneStatus", {
                      status: t(`billing.status.${oneOnOneSub.status}`),
                    })}
                  </p>
                ) : null}
                {!SUPABASE_ENABLED ? (
                  <p className="mt-1 text-meta text-fg-dim">{t("billing.demo")}</p>
                ) : null}
              </div>
              <Link href="/billing" className="btn btn-sm btn-primary">
                {t("billing.open")}
              </Link>
            </div>
          </section>
        </div>

        {/* Form-checks */}
        <section
          id="form-checks"
          className="surface-2 card-bleed p-6 md:p-8"
          aria-label={t("formChecks.ariaLabel")}
        >
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <div className="eyebrow mb-2">{t("formChecks.eyebrow")}</div>
              <div className="font-display text-section">
                {formChecks.length === 0
                  ? t("formChecks.titleEmpty")
                  : t("formChecks.titleWithData")}
              </div>
              <p className="text-meta text-fg-dim mt-1 max-w-md">
                {t("formChecks.description")}
              </p>
            </div>
            {reviewed.length > 0 ? (
              <span className="numeric text-micro border hairline-strong rounded-control px-2 py-1 inline-flex items-center gap-2 shrink-0">
                <span className="size-1.5 rounded-full bg-fg" />
                {reviewed.length === 1
                  ? t("formChecks.coachRepliesOne", { count: reviewed.length })
                  : t("formChecks.coachRepliesOther", { count: reviewed.length })}
              </span>
            ) : null}
          </div>

          {formChecks.length === 0 ? (
            <p className="text-meta text-fg-dim">
              {t("formChecks.emptyHint")}
            </p>
          ) : (
            <>
              <FormCheckProgressionCard progression={progression} />
              <ul className="space-y-4">
              {formChecks.map((f) => (
                <li key={f.id} className="rounded-tile border hairline bg-(--inset) overflow-hidden">
                  <header className="px-5 pt-5 pb-3 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="eyebrow mb-1">
                        {f.exerciseName ?? t("formChecks.exerciseFallback")}
                      </div>
                      <h3 className="font-display text-card">
                        {f.aiHeadline ?? t("formChecks.aiHeadlineFallback")}
                      </h3>
                      <div className="mt-1 text-micro text-fg-faint">
                        {new Date(f.createdAt).toLocaleString(dateLocale, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                    </div>
                  </header>

                  {f.videoUrl ? (
                    <div className="border-t hairline">
                      <video
                        src={f.videoUrl}
                        controls
                        playsInline
                        preload="metadata"
                        className="w-full max-h-[340px] object-contain bg-media"
                      />
                    </div>
                  ) : null}

                  {f.aiPos.length > 0 || f.aiNeg.length > 0 || f.aiFix ? (
                    <div className="px-5 py-4 border-t hairline grid gap-3 sm:grid-cols-2">
                      {f.aiPos.length > 0 ? (
                        <div>
                          <div className="eyebrow mb-1.5">{t("formChecks.good")}</div>
                          <ul className="space-y-1 text-copy text-fg/90">
                            {f.aiPos.map((p) => (
                              <li key={p} className="flex gap-2">
                                <span className="text-fg-faint">·</span>
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {f.aiNeg.length > 0 ? (
                        <div>
                          <div className="eyebrow mb-1.5">{t("formChecks.tightenUp")}</div>
                          <ul className="space-y-1 text-copy text-fg/90">
                            {f.aiNeg.map((n) => (
                              <li key={n} className="flex gap-2">
                                <span className="text-fg-faint">·</span>
                                <span>{n}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {f.aiFix ? (
                        <div className="sm:col-span-2 rounded-tile border hairline bg-(--card-solid) p-3">
                          <div className="eyebrow mb-1.5">{t("formChecks.coachTip")}</div>
                          <p className="text-copy text-fg/90">{f.aiFix}</p>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  {f.reviewedAt && f.coachNotes ? (
                    <div
                      className="px-5 py-4 border-t hairline-strong"
                      style={{ background: "var(--bg-3)" }}
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <span className="numeric text-micro border hairline-strong rounded-control px-2 py-0.5 inline-flex items-center gap-1.5">
                          <span className="size-1.5 rounded-full bg-fg" />
                          Mikael Munk · @Munk
                        </span>
                        <span className="numeric text-micro text-fg-faint">
                          {new Date(f.reviewedAt).toLocaleString(dateLocale, {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="text-copy text-fg whitespace-pre-wrap">
                        {f.coachNotes}
                      </p>
                    </div>
                  ) : (
                    <div className="px-5 py-3 border-t hairline">
                      <span className="text-meta text-fg-faint">
                        {t("formChecks.awaitingReview")}
                      </span>
                    </div>
                  )}
                </li>
              ))}
              </ul>
            </>
          )}

          <p className="text-meta text-fg-faint mt-5">
            {pending.length > 0
              ? t("formChecks.footerPending", {
                  pending: pending.length,
                  reviewed: reviewed.length,
                })
              : reviewed.length > 0
                ? t("formChecks.footerAllAnswered", { reviewed: reviewed.length })
                : ""}
          </p>
        </section>
      </Container>
    </>
  );
}

/** Top-N most recent PRs across all 4 lifts, newest first. */
function collectRecentPRs(lifts: LiftStats[], limit = 8): LiftPr[] {
  const all: LiftPr[] = [];
  for (const l of lifts) all.push(...l.prs);
  all.sort((a, b) => (a.date < b.date ? 1 : -1));
  return all.slice(0, limit);
}

export type FormCheckProgression = {
  count: number;
  averageScore: number | null;
  latestScore: number | null;
  firstScore: number | null;
  deltaSinceFirst: number | null;
  /** Scores in chronological order (oldest → newest). Used for sparkline. */
  scoreSeries: number[];
};

/**
 * Reduce a list of form-checks (newest-first) to progression stats.
 * Filters out entries without an AI score — coaches sometimes write
 * pure-notes reviews, and those shouldn't pollute the trend.
 */
function computeFormCheckProgression(
  checks: MyFormCheck[],
): FormCheckProgression {
  const scored = checks
    .filter((c): c is MyFormCheck & { aiScore: number } => c.aiScore != null)
    .slice()
    // Chronological for the chart — getMyFormChecks returns newest-first.
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    );

  if (scored.length === 0) {
    return {
      count: 0,
      averageScore: null,
      latestScore: null,
      firstScore: null,
      deltaSinceFirst: null,
      scoreSeries: [],
    };
  }

  const scoreSeries = scored.map((c) => c.aiScore);
  const firstScore = scoreSeries[0];
  const latestScore = scoreSeries[scoreSeries.length - 1];
  const averageScore = Math.round(
    scoreSeries.reduce((sum, s) => sum + s, 0) / scoreSeries.length,
  );

  return {
    count: scored.length,
    averageScore,
    latestScore,
    firstScore,
    deltaSinceFirst: scored.length >= 2 ? latestScore - firstScore : null,
    scoreSeries,
  };
}
