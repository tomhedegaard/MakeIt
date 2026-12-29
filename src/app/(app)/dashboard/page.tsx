import Link from "next/link";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { intlLocaleTag } from "@/i18n/config";
import Container from "@/components/Container";
import InstallHint from "@/components/pwa/InstallHint";
import { getSession } from "@/lib/auth";
import { TODAY_SESSION, totalSets } from "@/lib/workout";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import type { ReadinessBucket } from "@/lib/hrv/types";
import {
  getTodayCard,
  getStaleUnfinishedCard,
  getTodaySessionSignal,
  getUpcomingSessions,
  getRecentFeed,
  getMemberStats,
  type TodayCard,
  type CrewItem,
} from "@/lib/data/dashboard";
import { getActiveProgram } from "@/lib/data/coaching";
import { maybeAdvanceWeek } from "@/lib/data/week-progression";
import { getMyFormChecks } from "@/lib/data/me";
import { getLatestUnseenPromotion } from "@/lib/data/tier-events";
import TierBanner from "@/components/app/TierBanner";
import FirstTimeTour from "@/components/app/FirstTimeTour";
import { getTodayMindCheck } from "@/lib/data/mind";
import { getDailyIntake } from "@/lib/data/nutrition-intake";
import { getOrCreateNutritionProfile } from "@/lib/data/nutrition";
import { resolveDailyTargets } from "@/lib/nutrition/plan-macros";
import { getTodayAdaptation } from "@/lib/data/today-adaptation";
import { getHrvReadingSeries, getRecentSleepNights, getTogetherThisWeek } from "@/lib/data/hrv";
import { sleepSummary } from "@/lib/hrv/sleep";
import { getMemberBody } from "@/lib/data/body";
import { getRecentWeights } from "@/lib/data/weight";
import { copenhagenIsoDate } from "@/lib/data/nutrition-checkin";
import { copenhagenTodayIso, isoPlusDays } from "@/lib/dates/copenhagen";
import { copenhagenDate, sevenDayAverages } from "@/lib/health/body-rules";
import { hasAdultConfirmation } from "@/lib/auth/age";
import { createClient } from "@/lib/supabase/server";
import { isMealEstimateEnabled } from "@/app/(app)/nutrition/actions";
import Card from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import PageTitle from "@/components/ui/PageTitle";
import SectionHeader from "@/components/ui/SectionHeader";
import Avatar from "@/components/ui/Avatar";
import KeepOriginal from "@/components/dashboard/KeepOriginal";
import RestDayCard from "@/components/dashboard/RestDayCard";
import UnfinishedSessionCard from "@/components/dashboard/UnfinishedSessionCard";
import MorningSignal from "@/components/dashboard/MorningSignal";
import AdaptiveReasonStrip from "@/components/adaptive/AdaptiveReasonStrip";
import ConnectDotsStream from "@/components/dashboard/ConnectDotsStream";
import TodayProse from "@/components/dashboard/TodayProse";
import {
  demoEngineStrip,
  stripFromAvailableSignals,
} from "@/lib/adaptive/engine-strip";
import {
  buildTodayInsightStream,
  demoInsightStream,
} from "@/lib/dashboard/insight-stream";
import { getTodayProse } from "@/lib/data/today-prose";
import { resolveDashboardTodayHero } from "@/lib/dashboard/today-hero";
import { buildHrvBandView, isOutOfBand, qualitativeFromBucket, rmssdMsFromLn } from "@/lib/hrv/band";
import { demoSteadySeries } from "@/lib/hrv/demo-series";
import { loadDotsCopy, loadStripCopy } from "@/lib/ui/sprint-a-copy";
import {
  feedForSurface,
  statsForSurface,
  todayCardForSurface,
  upcomingForSurface,
} from "@/lib/trust/connected-first-run";
import { generatedSessionTitleKey, seedProgramNamePath } from "@/lib/i18n/member-bodycopy";
import YouthToday from "@/components/youth/YouthToday";
import { youthClaimsFor } from "@/lib/youth/account";
import { glasViewport } from "@/lib/design/glas-viewport";

type Translator = Awaited<ReturnType<typeof getTranslations<"Dashboard">>>;

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const generateViewport = glasViewport;

function localizeGeneratedTitle(title: string, t: Translator): string {
  const key = generatedSessionTitleKey(title);
  return key ? t(`todaySession.${key}`) : title;
}

/** The next three demo sessions, on the days the demo week strip gives them (Push, Deadlift, Hyper). */
function mockUpcoming(t: Translator, locale: string) {
  const today = copenhagenTodayIso();
  return [
    { offset: 1, t: t("upcoming.mock.pushTitle"),     m: t("todaySession.minutes", { count: 55 }) },
    { offset: 3, t: t("upcoming.mock.deadliftTitle"), m: t("todaySession.minutes", { count: 70 }) },
    { offset: 4, t: t("upcoming.mock.hyperTitle"),    m: t("todaySession.minutes", { count: 45 }) },
  ].map((row) => ({ ...row, d: fmtUpcomingDate(isoPlusDays(today, row.offset), t, locale) }));
}

function mockFeed(t: Translator) {
  return [
    { who: "@nina_dl",    what: t("crew.mock.ninaWhat"),   when: t("crew.mock.ninaWhen"),   pr: true,  tier: "Beast" },
    { who: "@kasper_s",   what: t("crew.mock.kasperWhat"), when: t("crew.mock.kasperWhen"), pr: false, tier: "Athlete" },
    { who: "@maria.lift", what: t("crew.mock.mariaWhat"),  when: t("crew.mock.mariaWhen"),  pr: false, tier: "Beast" },
  ];
}

function todayCardFromMock(t: Translator): TodayCard {
  return {
    id: TODAY_SESSION.id,
    programCode: TODAY_SESSION.programCode,
    programName: TODAY_SESSION.programName,
    week: TODAY_SESSION.week,
    isDeload: false,
    dayLabel: t("todaySession.mock.dayLabel"),
    title: t("todaySession.mock.title"),
    estimatedMinutes: TODAY_SESSION.estimatedMinutes,
    exerciseCount: TODAY_SESSION.exercises.length,
    setCount: totalSets(TODAY_SESSION),
    scheduledFor: null,
    exercises: TODAY_SESSION.exercises.map((ex) => ({
      name: ex.name,
      setCount: ex.sets.length,
      slug: ex.library?.slug ?? null,
    })),
  };
}

function fmtUpcomingDate(iso: string | null, t: Translator, locale: string): string {
  if (!iso) return t("upcoming.soon");
  const d = new Date(iso + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (d.getTime() === today.getTime()) return t("upcoming.today");
  if (d.getTime() === tomorrow.getTime()) return t("upcoming.tomorrow");
  return d.toLocaleDateString(intlLocaleTag(locale), { weekday: "short" }).replace(".", "");
}

type HrvChipData = {
  latestMs: number;
  bucket: ReadinessBucket | null;
  band: { lowMs: number; highMs: number } | null;
  nightsMs: number[];
};

/**
 * The Heart card: latest night, the personal band once it is steady, and
 * recent nights for the sparkline (same band view as /hrv). Demo mode
 * uses the steady fixture so Heart is visible without a wearable.
 */
async function getHrvChipData(memberId: string): Promise<HrvChipData | null> {
  const series = SUPABASE_ENABLED
    ? await getHrvReadingSeries(memberId, { rangeDays: 60 })
    : demoSteadySeries();
  const view = buildHrvBandView(series);
  if (view.latestMs === null) return null;
  return {
    latestMs: view.latestMs,
    bucket: series[series.length - 1].readinessBucket,
    band:
      view.state === "steady" && view.bandLowMs !== null && view.bandHighMs !== null
        ? { lowMs: view.bandLowMs, highMs: view.bandHighMs }
        : null,
    nightsMs: series.map((r) => rmssdMsFromLn(r.lnRmssd)),
  };
}

export default async function TodayPage() {
  const member = (await getSession())!;

  // MakeIt Ung: its own I dag, without kcal, body weight or HRV numbers.
  const youth = SUPABASE_ENABLED ? await youthClaimsFor(member.id) : null;
  if (youth) {
    return <YouthToday memberId={member.id} name={member.displayName ?? member.handle} mind={youth.mind} />;
  }

  const locale = await getLocale();
  const t = await getTranslations("Dashboard");
  const tCoach = await getTranslations("Coaching");
  const [stripCopy, dotsCopy] = await Promise.all([
    loadStripCopy(),
    loadDotsCopy(),
  ]);
  const connected = SUPABASE_ENABLED;
  // Everything independent loads in one batch. Demo mode skips the
  // dashboard queries exactly as before (null → surface fallbacks).
  const [
    todayDb,
    staleDb,
    activeProgramDb,
    todaySignal,
    upcomingDb,
    feedDb,
    statsDb,
    myChecks,
    promotion,
    hrv,
    mindToday,
    prose,
    intakeRaw,
    demoProfile,
    estimateEnabled,
    body,
  ] = await Promise.all([
    connected ? getTodayCard(member.id) : null,
    connected ? getStaleUnfinishedCard(member.id) : null,
    connected ? getActiveProgram(member.id) : null,
    connected ? getTodaySessionSignal(member.id) : null,
    connected ? getUpcomingSessions(member.id, 3) : null,
    connected ? getRecentFeed(3) : null,
    connected ? getMemberStats(member.id) : null,
    // Coach-review notification: count reviewed form-checks with notes.
    // (No "read" state in v1.)
    getMyFormChecks(member.id, 5),
    // Tier promotion banner: latest unseen tier-up.
    getLatestUnseenPromotion(member.id),
    // Morning signal inputs (C5).
    getHrvChipData(member.id),
    getTodayMindCheck(member.id),
    getTodayProse(member.id),
    getDailyIntake(member.id),
    // Demo has no intake rows and no plan, so the food cell would show
    // "0 kcal" without a goal. The demo profile's target, resolved the
    // same way the demo meal plan resolves it, fills that in.
    connected ? null : getOrCreateNutritionProfile(member.id),
    isMealEstimateEnabled(member),
    getMemberBody(member.id),
  ]);
  // An active program with nothing left to train: the week change failed, or
  // the member got stuck before skipped sessions counted. Lay the week out now.
  if (activeProgramDb && !todayDb && !staleDb && !upcomingDb?.length && (await maybeAdvanceWeek(member.id))) {
    redirect("/dashboard");
  }
  const mindChecked = mindToday != null;
  // The weight card is opt-in, needs a confirmed 18+ and is gone when
  // numbers are hidden (spec §S).
  const weightCard =
    body.showWeightCard && !body.hideNumbers && (await adultConfirmed())
      ? {
          averages: sevenDayAverages(
            (await getRecentWeights(member.id, 21)).map((w) => ({ kg: Number(w.kg), date: copenhagenDate(w.loggedAt) })),
            copenhagenIsoDate(),
          ),
          pejlemaerkeKg: body.pejlemaerkeKg,
        }
      : null;

  // Sleep the member logged on Heart (same UTC day key as the log action).
  const sleepNights = await getRecentSleepNights(member.id);
  const sleepWeek = sleepSummary(sleepNights);
  const sleepSignal = {
    lastNight: sleepNights.find((n) => n.date === new Date().toISOString().slice(0, 10))?.hours ?? null,
    avgHours: sleepWeek?.avgHours ?? null,
    nights: sleepWeek?.nights ?? 0,
  };

  const todayRaw = todayCardForSurface({
    connected,
    fromDb: todayDb,
    demo: todayCardFromMock(t),
  });
  const today = todayRaw
    ? {
        ...todayRaw,
        title: localizeGeneratedTitle(todayRaw.title, t),
        programCode: activeProgramDb?.code ?? todayRaw.programCode,
        programName: activeProgramDb?.name ?? todayRaw.programName ?? todayRaw.programCode,
        week: activeProgramDb?.currentWeek ?? todayRaw.week,
      }
    : todayRaw;
  const stale = staleDb
    ? {
        ...staleDb,
        title: localizeGeneratedTitle(staleDb.title, t),
      }
    : null;
  const upcomingRaw = upcomingForSurface({ connected, fromDb: upcomingDb });
  const upcoming = upcomingRaw
    ? upcomingRaw.map((row) => ({
        ...row,
        title: localizeGeneratedTitle(row.title, t),
      }))
    : upcomingRaw;
  const feed = feedForSurface({ connected, fromDb: feedDb });
  const stats = statsForSurface({ connected, fromDb: statsDb });

  const reviewedCount = myChecks.filter(
    (c) => c.reviewedAt && c.coachNotes
  ).length;

  const demoTargets = intakeRaw.targetKcal == null && demoProfile ? resolveDailyTargets(demoProfile) : null;
  const targetKcal = demoTargets ? demoTargets.kcal : intakeRaw.targetKcal;
  const targetProtein = demoTargets ? demoTargets.proteinG : intakeRaw.targetProtein;

  // Today's adaptation (C1) needs today's session id.
  const adaptation = await getTodayAdaptation(member.id, today?.id ?? null);

  const engineStrip = connected
    ? stripFromAvailableSignals({
        hasHrv: hrv != null,
        readinessBucket: hrv?.bucket ?? null,
        hasSession: today != null,
      })
    : demoEngineStrip();

  const insightCards = connected
    ? buildTodayInsightStream({
        hasHrv: hrv != null,
        qualitative: qualitativeFromBucket(hrv?.bucket ?? null),
        outOfBand: isOutOfBand(hrv?.bucket ?? null),
        mindCheckedToday: mindChecked,
        hasSession: today != null,
      })
    : demoInsightStream();

  const programName = today?.programName ?? today?.programCode ?? "";
  const programNamePath = today ? seedProgramNamePath(today.programCode, programName) : null;
  const programLabel = programNamePath ? tCoach(programNamePath) : programName;
  const restProgramName = activeProgramDb?.name ?? activeProgramDb?.code ?? "";
  const restProgramPath = activeProgramDb
    ? seedProgramNamePath(activeProgramDb.code, restProgramName)
    : null;
  const restProgramLabel = restProgramPath ? tCoach(restProgramPath) : restProgramName;
  const todayHero = resolveDashboardTodayHero({
    hasOpenTodaySession: today != null,
    hasActiveProgram: activeProgramDb != null,
    sessionState: todaySignal?.state ?? null,
  });

  return (
    <Container className="relative isolate py-6 lg:py-12 space-y-8">
      <FirstTimeTour />

      {/* 1. header: the date and "I dag." The week, the program and the
          HQ/Munk line live on Træn, so the two tabs no longer open alike. */}
      <div className="relative pt-2">
        <PageTitle kicker={todayHeading(locale)} title={t("greeting.title")} />
        {/* Nøgletallene står på titlens linje, til højre (DESIGN.md, I dag). */}
          <div className="absolute bottom-0.5 right-0 flex gap-5 text-right">
            <div>
              <div className="text-micro text-fg-dim">{t("greeting.streakLabel")}</div>
              <div>
                <span className="font-display text-section numeric lit">{stats?.streakDays ?? (connected ? 0 : 12)}</span>{" "}
                <span className="text-meta text-fg-dim">{t("greeting.streakUnit")}</span>
              </div>
            </div>
            {/* Reps balance: the numbers card that carried it moved to Træn (#160). */}
            <Link href="/reps" className="block lift">
              <div className="text-micro text-fg-dim">
                {t("greeting.repsLabel")} · {member.tier}
              </div>
              <div className="font-display text-section numeric lit">
                {new Intl.NumberFormat(intlLocaleTag(locale)).format(stats?.repsBalance ?? (connected ? 0 : 1420))}
              </div>
            </Link>
          </div>
      </div>

      {/*
        From lg: main column (session, prose, insights) beside a side rail
        (morning signal, numbers, upcoming, crew). DOM order is the phone
        order. The rail spans the flexible middle row, so it starts right
        under the morning signal instead of waiting for the session card.
      */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_24rem] lg:grid-rows-[auto_1fr_auto_auto] lg:gap-x-10 items-start">
      {/* 2. todaySession */}
      <div className="lg:col-start-1 lg:row-start-1 lg:row-span-2">
      {today ? (
        // The one glass card on the page (DESIGN.md, The Glass Rule): HQ's
        // line on top, then the session, its three numbers and the action.
        <section
          data-card="primary"
          data-domain="body"
          data-dashboard="todaySession"
          aria-label={t("todaySession.ariaLabel")}
          className="glass overflow-hidden max-md:-mx-1.5"
        >
          <AdaptiveReasonStrip model={engineStrip} copy={stripCopy} glass />

          <div className="px-5 pt-3 pb-4">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="eyebrow eyebrow-domain">{t("todaySession.eyebrow", { programName: programLabel, week: today.week })}</span>
              {today.isDeload ? (
                <span className="chip ml-auto numeric text-micro px-2 py-0.5">
                  {t("todaySession.deload")}
                </span>
              ) : null}
            </div>
            <h2 className="font-display text-section mt-1.5">
              {today.dayLabel}
            </h2>
            <p className="mt-1 text-fg-dim text-meta md:text-copy">{today.title}</p>

            <div className="mt-3 grid grid-cols-3 divide-x">
              <div>
                <div className="text-micro text-fg-dim">{t("todaySession.exercises")}</div>
                <div className="mt-0.5 font-display text-section numeric lit">{today.exerciseCount}</div>
              </div>
              <div className="pl-3.5">
                <div className="text-micro text-fg-dim">{t("todaySession.sets")}</div>
                <div className="mt-0.5 font-display text-section numeric lit">{today.setCount}</div>
              </div>
              <div className="pl-3.5">
                <div className="text-micro text-fg-dim">{t("todaySession.estTime")}</div>
                <div className="mt-0.5">
                  <span className="font-display text-section numeric lit">{today.estimatedMinutes}</span>{" "}
                  <span className="text-fg-dim text-meta">{t("todaySession.minuteUnit")}</span>
                </div>
              </div>
            </div>

            {/* Start sits above the exercise list so it stays above the fold on phones (spec §6). */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              <Link href={`/session/${today.id}`} className="btn btn-primary flex-1">
                {t("todaySession.start")}
              </Link>
              {adaptation ? (
                <KeepOriginal
                  modifierId={adaptation.modifierId}
                  sessionId={today.id}
                  accepted={adaptation.acceptedByMember}
                />
              ) : null}
            </div>
          </div>

          <ul className="divide-y border-t hairline">
            {today.exercises.map((ex, i) => {
              const row = (
                <>
                  <span className="numeric text-fg-faint text-micro w-6">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="flex-1 min-w-0 text-fg-body text-copy">{ex.name}</span>
                  <span className="numeric text-fg-faint text-micro">{ex.setCount}{t("todaySession.setCountSuffix")}</span>
                </>
              );
              return (
                <li key={`${ex.name}-${i}`}>
                  {ex.slug ? (
                    <Link
                      href={`/train/exercises/${ex.slug}`}
                      className="px-5 py-3 flex items-center gap-4 lift"
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className="px-5 py-3 flex items-center gap-4">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : todayHero === "rest" && activeProgramDb ? (
        <RestDayCard
          ariaLabel={t("todaySession.ariaLabel")}
          className="glass overflow-hidden max-md:-mx-1.5"
          eyebrow={t("todaySession.restEyebrow", {
            programName: restProgramLabel,
            week: activeProgramDb.currentWeek,
            weeks: activeProgramDb.weeks,
          })}
          title={t("todaySession.restTitle")}
          body={t("todaySession.restBody")}
          actionHref="/coaching"
          actionLabel={t("todaySession.restCta")}
        />
      ) : (
        <EmptyState
          role="region"
          aria-label={t("todaySession.ariaLabel")}
          data-dashboard="todaySession"
          data-domain="body"
          data-today-empty=""
          className="max-md:-mx-1.5"
          title={t("todaySession.emptyTitle")}
          body={t("todaySession.emptyBody")}
          actionHref="/coaching"
          actionLabel={t("todaySession.emptyCta")}
        />
      )}
      {stale ? (
        <div className="mt-3">
          <UnfinishedSessionCard session={stale} />
        </div>
      ) : null}
      </div>

      {/* 3. morningSignal */}
      <div className="lg:col-start-2 lg:row-start-1">
      <MorningSignal
        estimateEnabled={estimateEnabled}
        input={{
          hrv,
          mind: mindToday ? { energy: mindToday.energy, stress: mindToday.stress, focus: mindToday.focus } : null,
          intake: {
            consumedKcal: intakeRaw.consumedKcal,
            targetKcal,
            consumedProtein: intakeRaw.consumedProtein,
            targetProtein,
          },
          trainingDay: today != null,
          hideNumbers: body.hideNumbers,
          weight: weightCard,
          sleep: sleepSignal,
          together: await getTogetherThisWeek(member.id),
        }}
      />
      </div>

      <div className="space-y-8 lg:col-start-1 lg:row-start-3">

      {/* 5. prose, with the cross-domain insight cards under it */}
      <TodayProse model={prose} />
      <ConnectDotsStream cards={insightCards} copy={dotsCopy} />

      </div>

      <div className="space-y-8 lg:col-start-2 lg:row-start-2 lg:row-span-2">

      {/* 6. upcoming */}
      <section data-dashboard="upcoming">
        <SectionHeader
          title={t("upcoming.title")}
          href="/coaching"
          linkLabel={t("upcoming.seeWeek")}
        />
        {upcoming && upcoming.length > 0 ? (
          <ul className="surface-2 divide-y hairline overflow-hidden max-md:-mx-1.5">
            {upcoming.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/session/${row.id}`}
                  className="px-4 py-3 flex items-center gap-4 lift"
                >
                  <span className="eyebrow w-16 shrink-0">{fmtUpcomingDate(row.scheduledFor, t, locale)}</span>
                  <span className="flex-1 min-w-0 text-copy text-fg/90 text-pretty">{row.title}</span>
                  <span className="numeric text-fg-faint text-micro shrink-0">{t("todaySession.minutes", { count: row.estimatedMinutes })}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : upcoming === null ? (
          <ul className="surface-2 divide-y hairline overflow-hidden max-md:-mx-1.5">
            {mockUpcoming(t, locale).map((row) => (
              <li key={row.d} className="px-4 py-3 flex items-center gap-4">
                <span className="eyebrow w-16 shrink-0">{row.d}</span>
                <span className="flex-1 min-w-0 text-copy text-fg/90 text-pretty">{row.t}</span>
                <span className="numeric text-fg-faint text-micro shrink-0">{row.m}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="surface-2 p-6 text-meta text-fg-dim max-md:-mx-1.5">
            {stale ? t("upcoming.emptyWithUnfinished") : t("upcoming.empty")}
          </div>
        )}
      </section>

      {/* 8. crew */}
      <section data-dashboard="crew">
        <SectionHeader
          title={t("crew.title")}
          href="/community"
          linkLabel={t("crew.seeFeed")}
        />
        {feed && feed.length > 0 ? (
          <ul className="surface-2 divide-y hairline overflow-hidden max-md:-mx-1.5">
            {feed.map((row) => (
              <CrewRow key={row.id} {...row} prLabel={t("crew.prBadge")} />
            ))}
          </ul>
        ) : feed === null ? (
          <ul className="surface-2 divide-y hairline overflow-hidden max-md:-mx-1.5">
            {mockFeed(t).map((row, i) => (
              <CrewRow key={i} id={String(i)} {...row} prLabel={t("crew.prBadge")} />
            ))}
          </ul>
        ) : (
          <div className="surface-2 p-6 text-meta text-fg-dim max-md:-mx-1.5">
            {t("crew.empty")}
            <div className="mt-3">
              <Link href="/community" className="btn btn-sm">{t("crew.share")}</Link>
            </div>
          </div>
        )}
      </section>

      </div>

      {/* Last on a phone (spec §6.1 "nederst"), under the main column on lg. */}
      <div className="lg:col-start-1 lg:row-start-4">
        {/* Fortællebånd (spec §6.1): the human signature sits at the bottom
            of the day, after HQ's reading. */}
        {reviewedCount > 0 ? (
          <Card as="section" className="max-md:-mx-1.5">
            <SectionHeader
              eyebrow={t("formChecks.bandKicker")}
              title={`${t("formChecks.answeredBefore")} ${t("formChecks.answeredCount", { count: reviewedCount })}`}
            />
            <Link href="/profile#form-checks" className="btn btn-sm">
              {t("formChecks.seeAnswer")}
            </Link>
          </Card>
        ) : null}
      </div>
      </div>

      {/* 9. tierBanner */}
      {promotion ? (
        <TierBanner
          eventId={promotion.id}
          fromTier={promotion.fromTier}
          toTier={promotion.toTier}
        />
      ) : null}

      {/* 10. installHint */}
      <InstallHint />
    </Container>
  );
}

function CrewRow({
  who, what, when, pr, prLabel,
}: Pick<CrewItem, "id" | "who" | "what" | "when" | "pr"> & { tier?: string; prLabel: string }) {
  return (
    <li className="px-4 py-3 flex items-center gap-3">
      <Avatar handle={who} />
      <div className="flex-1 min-w-0">
        <div className="text-copy break-words">
          <span className="text-fg">{who}</span>{" "}
          <span className="text-fg-dim">{what}</span>
        </div>
        <div className="text-micro text-fg-faint mt-0.5">{when}</div>
      </div>
      {pr ? (
        <span className="chip numeric text-micro px-2 py-0.5 shrink-0">
          {prLabel}
        </span>
      ) : null}
    </li>
  );
}

/** "Lørdag 1. november": today's date in Copenhagen, in the member's locale. */
function todayHeading(locale: string): string {
  const label = new Date().toLocaleDateString(intlLocaleTag(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Copenhagen",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** The signed-in user's 18+ confirmation (auth metadata, #126). Demo counts as confirmed. */
async function adultConfirmed(): Promise<boolean> {
  if (!SUPABASE_ENABLED) return true;
  const supabase = await createClient();
  if (!supabase) return false;
  const { data } = await supabase.auth.getUser();
  return hasAdultConfirmation(data.user?.user_metadata);
}
