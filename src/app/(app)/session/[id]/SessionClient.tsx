"use client";

import { useCallback, useMemo, useState, useTransition, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { intlLocaleTag } from "@/i18n/config";
import { cn, formatNumber } from "@/lib/utils";
import type { Exercise, Session } from "@/lib/workout";
import type { FormCheckQuota } from "@/lib/data/form-check-quota";
import AnatomyFigure from "@/components/anatomy/AnatomyFigure";
import SessionExerciseDemo from "@/components/exercise/SessionExerciseDemo";
import { buildCuePhaseMap } from "@/lib/exercise/cue-phase-mapping";
import { resolveSessionDemoAssetUrl } from "@/lib/data/session-demo-assets";
import Stepper from "@/components/ui/Stepper";
import RpeSelect from "@/components/ui/RpeSelect";
import RestTimer from "@/components/ui/RestTimer";
import { Sheet, SheetContent } from "@/components/ui/Sheet";
import Progress from "@/components/ui/Progress";
import SectionHeader from "@/components/ui/SectionHeader";
import FormCheckThread from "@/components/form-check/FormCheckThread";
import {
  demoFormQueueItems,
  threadsForLift,
  type FormQueueItem,
} from "@/lib/form-queue/queue";
import Container from "@/components/Container";
import HrvReadinessNudge from "@/components/hrv/HrvReadinessNudge";
import AdaptationCard from "@/components/adaptive/AdaptationCard";
import type { ActiveAdaptation } from "@/lib/adaptive/explanation";
import { formatSetTarget, formatWork, setKind } from "@/lib/programs/set-target";
import type { SwapOption, SwapResult } from "@/lib/data/exercise-swap";
import SwapExercise from "./SwapExercise";
import { logSetAction, completeSessionAction } from "./actions";
import { Camera, X } from "lucide-react";
import { ICON } from "@/components/ui/icon";
import { useYouth } from "@/components/youth/YouthContext";
import { PrimaryMuscleTags, StatCell, dominantView } from "./session-parts";

// 725 lines of camera + upload UI only matter once the member taps "Optag".
const FormCheckSheet = dynamic(() => import("@/components/ui/FormCheckSheet"), {
  ssr: false,
});

type Logged = Record<
  string,
  {
    weight: number;
    reps: number;
    rpe: number | null;
    /** Sets on time or distance; null on ordinary sets. */
    seconds: number | null;
    distanceM: number | null;
    done: boolean;
  }
>;

function setKey(exId: string, setId: string) {
  return `${exId}:${setId}`;
}

/**
 * Hydrate `logged` from any sets that already have logged_at set in DB.
 */
function buildInitialLogged(session: Session): Logged {
  const m: Logged = {};
  for (const ex of session.exercises) {
    for (const s of ex.sets) {
      if (s.done) {
        m[setKey(ex.id, s.id)] = {
          weight: s.loggedWeight ?? s.targetWeight,
          reps: s.loggedReps ?? s.targetReps,
          rpe: s.loggedRpe ?? s.targetRpe ?? null,
          seconds: s.loggedSeconds ?? s.targetSeconds ?? null,
          distanceM: s.loggedDistanceM ?? s.targetDistanceM ?? null,
          done: true,
        };
      }
    }
  }
  return m;
}

/**
 * Find the first not-yet-logged set across all exercises.
 */
function findResumePoint(session: Session): { exIdx: number; setIdx: number } {
  for (let i = 0; i < session.exercises.length; i++) {
    const ex = session.exercises[i];
    for (let j = 0; j < ex.sets.length; j++) {
      if (!ex.sets[j].done) return { exIdx: i, setIdx: j };
    }
  }
  // All done — point at the last set so UI doesn't crash.
  const last = session.exercises.length - 1;
  return { exIdx: last, setIdx: session.exercises[last].sets.length - 1 };
}

type Swap = { result: SwapResult; last: SwapOption["last"] };

/** Lay this visit's swaps over the session the server rendered. */
function withSwaps(session: Session, swaps: Record<string, Swap>): Session {
  return {
    ...session,
    exercises: session.exercises.map((ex) => {
      const swap = swaps[ex.id]?.result;
      if (!swap) return ex;
      return {
        ...ex,
        name: swap.name,
        cue: undefined,
        library: swap.library,
        swappedFrom: swap.swappedFrom ?? undefined,
        swapSuggested: undefined,
        sets: ex.sets.map((s) => ({
          ...s,
          targetWeight: swap.weights[s.id] ?? 0,
          chooseWeight: swap.weights[s.id] == null || undefined,
          adapted: undefined,
        })),
      };
    }),
  };
}

export default function SessionClient({
  session: serverSession,
  formCheckQuota,
  readinessNudge = null,
  adaptation = null,
}: {
  session: Session;
  formCheckQuota: FormCheckQuota;
  readinessNudge?: { bucket: "low" | "very_low" } | null;
  adaptation?: ActiveAdaptation | null;
}) {
  const router = useRouter();
  const [swaps, setSwaps] = useState<Record<string, Swap>>({});
  const session = useMemo(() => withSwaps(serverSession, swaps), [serverSession, swaps]);
  const t = useTranslations("Session");
  const tag = intlLocaleTag(useLocale());
  const fmt = (n: number) => formatNumber(n, tag);

  const initialLogged = useMemo(() => buildInitialLogged(session), [session]);
  const initialPoint = useMemo(() => findResumePoint(session), [session]);

  const [exIdx, setExIdx] = useState(initialPoint.exIdx);
  const [setIdx, setSetIdx] = useState(initialPoint.setIdx);
  const [logged, setLogged] = useState<Logged>(initialLogged);
  const [resting, setResting] = useState<{ secs: number; kind: "rest" | "work" } | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [formCheckOpen, setFormCheckOpen] = useState(false);
  const youth = useYouth();
  // Glas og Grafit (DESIGN.md): passet er Grafit. MakeIt Ung er stadig Nord
  // (Nat), så det, der ikke er ens i Nord, står bag dette flag.
  const grafit = !youth;
  const [queued, setQueued] = useState<FormQueueItem[]>([]);
  // Null until the server answers: no invented number in the done sheet (spec §7.6).
  const [repsAwarded, setRepsAwarded] = useState<number | null>(null);
  const [repsFailed, setRepsFailed] = useState(false);
  const [restAnnounce, setRestAnnounce] = useState("");
  const [, startTransition] = useTransition();

  const ex = session.exercises[exIdx];
  const set = ex.sets[setIdx];
  const k = setKey(ex.id, set.id);
  // "Vælg selv": start from what the member just lifted in this exercise,
  // so the weight is picked once and not once per set.
  const pickedWeight = ex.sets
    .slice(0, setIdx)
    .map((s) => logged[setKey(ex.id, s.id)])
    .findLast((l) => l?.done)?.weight;
  const current = logged[k] ?? {
    weight: set.chooseWeight ? (pickedWeight ?? 0) : set.targetWeight,
    reps: set.targetReps,
    rpe: set.targetRpe ?? null,
    seconds: set.targetSeconds ?? null,
    distanceM: set.targetDistanceM ?? null,
    done: false,
  };
  const units = {
    reps: t("units.reps"),
    kg: t("units.kg"),
    sec: t("units.seconds"),
    min: t("units.minutes"),
    m: t("units.metres"),
  };
  const kind = setKind({ seconds: set.targetSeconds, distanceM: set.targetDistanceM });
  // A run or a balance hold has no load, so it gets no weight field.
  const hasLoad = kind === "reps" || set.chooseWeight === true || set.targetWeight > 0;
  // Long work is set in minutes, short holds in seconds.
  const inMinutes = (set.targetSeconds ?? 0) >= 120;

  const totalSets = useMemo(
    () => session.exercises.reduce((a, e) => a + e.sets.length, 0),
    [session]
  );
  const completedSets = useMemo(
    () => Object.values(logged).filter((v) => v.done).length,
    [logged]
  );

  function patch(partial: Partial<Logged[string]>) {
    setLogged((prev) => ({
      ...prev,
      [k]: { ...current, ...partial },
    }));
  }

  function applySwap(result: SwapResult, last: Swap["last"]) {
    setSwaps((prev) => ({ ...prev, [ex.id]: { result, last } }));
    // A weight dialled in for the old exercise must not follow along.
    setLogged((prev) =>
      Object.fromEntries(Object.entries(prev).filter(([key]) => !ex.sets.some((s) => key === setKey(ex.id, s.id)))),
    );
  }
  const lastLift = swaps[ex.id]?.last;

  function logSet() {
    // Optimistic local update
    const updated: Logged = {
      ...logged,
      [k]: { ...current, done: true },
    };
    setLogged(updated);

    // Persist (no-op in demo mode)
    startTransition(async () => {
      await logSetAction({
        sessionId: session.id,
        setId: set.id,
        weight: current.weight,
        reps: current.reps,
        rpe: current.rpe,
        seconds: current.seconds,
        distanceM: current.distanceM,
      });
    });

    const isLastSetOfEx = setIdx === ex.sets.length - 1;
    const isLastEx = exIdx === session.exercises.length - 1;

    if (isLastSetOfEx && isLastEx) {
      // Complete the session and award Reps
      startTransition(async () => {
        const res = await completeSessionAction(session.id);
        if (res.ok) setRepsAwarded(res.repsAwarded);
        else setRepsFailed(true);
      });
      setDoneOpen(true);
      return;
    }

    if (set.restSec && set.restSec > 0) startRest(set.restSec);
    // A work clock must not run on into the next set.
    else setResting(null);

    if (isLastSetOfEx) {
      setExIdx(exIdx + 1);
      setSetIdx(0);
    } else {
      setSetIdx(setIdx + 1);
    }
  }

  function startRest(secs: number) {
    setRestAnnounce("");
    setResting({ secs, kind: "rest" });
  }

  function startWork() {
    setRestAnnounce("");
    setResting({ secs: current.seconds || (set.targetSeconds ?? 0), kind: "work" });
  }

  const sessionVolume = useMemo(
    () =>
      Object.values(logged).reduce(
        (a, v) => a + (v.done ? v.weight * v.reps : 0),
        0
      ),
    [logged]
  );

  const sessionSeconds = Object.values(logged).reduce((a, v) => a + (v.done ? (v.seconds ?? 0) : 0), 0);

  return (
    <div className={cn("min-h-dvh flex flex-col", !grafit && "bg-bg")}>
      {/* Top bar */}
      <header className="safe-top sticky top-0 z-30 glass glass-bar">
        <div className="px-4 lg:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setExitOpen(true)}
            aria-label={t("topBar.exit")}
            className="size-11 surface-2 rounded-control flex items-center justify-center"
          >
            <X {...ICON} className="size-5" />
          </button>

          <div className="flex-1 min-w-0 text-center">
            {/* Program line is a label; the current exercise is the page's h1. */}
            <p className="text-meta text-fg-dim">
              {t("topBar.programLine", {
                programCode: session.programCode,
                week: session.week,
                dayLabel: session.dayLabel,
              })}
            </p>
            <div className="tabular text-micro text-fg-dim">
              {t("topBar.setsCount", { completed: completedSets, total: totalSets })}
            </div>
          </div>

          <div className="size-11" aria-hidden />
        </div>

        <Progress
          value={completedSets}
          max={totalSets}
          label={t("topBar.setsCount", { completed: completedSets, total: totalSets })}
          className="bg-bg-3"
        />
      </header>

      {/* Main column */}
      <main className="flex-1 flex flex-col">
      <Container
        size="narrow"
        className={
          resting
            ? "flex-1 px-4 py-6 pb-52 md:px-10 lg:pb-12 space-y-6"
            : "flex-1 px-4 py-6 pb-40 md:px-10 lg:pb-12 space-y-6"
        }
      >
        {/*
          Adaptive engine card supersedes the V2.4 nudge: if we already
          adapted the session, the card carries the richer "here's what
          we changed" message and the nudge's "your HRV is low" advice
          would be redundant or outdated.
        */}
        {adaptation ? (
          <AdaptationCard adaptation={adaptation} sessionId={session.id} />
        ) : (
          <HrvReadinessNudge nudge={readinessNudge} />
        )}

        {/*
          Paused session: render the active-recovery replacement block
          instead of the exercise + logging UI. Members shouldn't be
          tempted to log sets when the engine + Munk have agreed today
          is a rest day.
        */}
        {session.pausedReplacement ? (
          <section
            aria-labelledby="paused-heading"
            className="surface-2 p-6 lg:p-8 space-y-4"
          >
            <h2 id="paused-heading" className="text-section numeric tracking-tight">
              {session.pausedReplacement.title}
            </h2>
            <p className="text-copy text-fg-dim">
              {session.pausedReplacement.body}
            </p>
          </section>
        ) : null}

        {/* Exercise card */}
        <ExerciseSection
          key={`${ex.id}:${ex.name}`}
          ex={ex}
          // Only before the first set: after that the sets belong to it.
          swap={
            !youth && ex.library && !ex.sets.some((s) => logged[setKey(ex.id, s.id)]?.done) ? (
              <SwapExercise sessionExerciseId={ex.id} exerciseName={ex.swappedFrom ?? ex.name} onSwapped={applySwap} />
            ) : null
          }
          exIdx={exIdx}
          setIdx={setIdx}
          totalExercises={session.exercises.length}
          threads={threadsForLift(queued, ex.name)}
          earlierThreads={threadsForLift(demoFormQueueItems(), ex.name)}
          threadCopy={{
            eyebrow: t("exercise.thread.eyebrow"),
            pending: t("exercise.thread.pending"),
            reviewed: t("exercise.thread.reviewed"),
            voice: t("exercise.thread.voice"),
            youFilmed: t("exercise.thread.youFilmed"),
            munkReply: t("exercise.thread.munkReply"),
            earlierEyebrow: t("exercise.thread.earlierEyebrow"),
            youFilmedEarlier: t("exercise.thread.youFilmedEarlier"),
          }}
          onOpenFormCheck={() => setFormCheckOpen(true)}
          youth={Boolean(youth)}
        >
          {/* Targets row: the pass's one glass card in Grafit (nøgletal i
              kort, DESIGN.md); Nord keeps its cell grid. */}
          <section
            className={
              grafit
                ? cn("glass grid grid-cols-3 divide-x hairline *:p-4 *:text-center", !hasLoad && "grid-cols-2")
                : cn(
                    "grid grid-cols-3 gap-px bg-line border hairline overflow-hidden *:bg-bg-2 *:p-4 *:text-center",
                    !hasLoad && "grid-cols-2",
                  )
            }
          >
            {hasLoad ? (
            <div>
              <div className="eyebrow mb-1 flex items-center justify-center gap-1.5">
                <span>{t("targets.goal")}</span>
                {set.adapted?.kind === "weight_reduced" ? (
                  <span
                    className="chip text-micro px-1.5 py-0.5 text-fg-dim"
                    title={t("targets.reducedFrom", { weight: fmt(set.adapted.originalWeight) })}
                  >
                    −{set.adapted.percent}%
                  </span>
                ) : null}
              </div>
              {set.chooseWeight ? (
                <>
                  <div className="text-section">{t("targets.choose")}</div>
                  <div className="text-micro text-fg-dim mt-1 numeric">
                    {lastLift
                      ? t("targets.lastLift", { weight: fmt(lastLift.weight) })
                      : t("targets.chooseHint")}
                  </div>
                </>
              ) : (
                <div className="numeric text-section lit">
                  {fmt(set.targetWeight)}{" "}
                  <span className="text-fg-dim text-meta">kg</span>
                </div>
              )}
              {set.adapted?.kind === "weight_reduced" ? (
                <div className="text-micro text-fg-dim mt-1 numeric">
                  {t("targets.original", { weight: fmt(set.adapted.originalWeight) })}
                </div>
              ) : null}
            </div>
            ) : null}
            <div>
              <div className="eyebrow mb-1">{t(`targets.${kind}`)}</div>
              <div className="numeric text-section lit">
                {kind === "reps"
                  ? set.targetReps
                  : formatWork({ seconds: set.targetSeconds, distanceM: set.targetDistanceM }, units)}
              </div>
            </div>
            <div>
              <div className="eyebrow mb-1">{t("targets.rpe")}</div>
              <div className="numeric text-section lit">{set.targetRpe ? fmt(set.targetRpe) : "-"}</div>
            </div>
          </section>

          {/* Steppers */}
          <section className="space-y-3">
            {hasLoad ? (
            <Stepper
              name="weight"
              value={current.weight}
              step={2.5}
              min={0}
              unit="kg"
              label={t("steppers.weight")}
              onChange={(weight) => patch({ weight })}
            />
            ) : null}
            {kind === "time" ? (
              <Stepper
                name="seconds"
                value={inMinutes ? (current.seconds ?? 0) / 60 : (current.seconds ?? 0)}
                step={inMinutes ? 0.5 : 5}
                min={0}
                unit={inMinutes ? units.min : units.sec}
                label={t("steppers.time")}
                onChange={(v) => patch({ seconds: Math.round(inMinutes ? v * 60 : v) })}
              />
            ) : kind === "distance" ? (
              <Stepper
                name="distance"
                value={current.distanceM ?? 0}
                step={5}
                min={0}
                max={99_999}
                unit={units.m}
                label={t("steppers.distance")}
                onChange={(distanceM) => patch({ distanceM })}
              />
            ) : (
            <Stepper
              name="reps"
              value={current.reps}
              step={1}
              min={0}
              unit="reps"
              label={t("steppers.reps")}
              onChange={(reps) => patch({ reps })}
            />
            )}
          </section>

          {/* RPE */}
          <section>
            <div className="eyebrow mb-3">{t("rpe.label")}</div>
            <RpeSelect value={current.rpe} onChange={(rpe) => patch({ rpe })} />
          </section>

          {/* Sets list for this exercise */}
          <section>
            <div className="eyebrow mb-3">{t("sets.title")}</div>
            <ol className="surface-2 divide-y hairline overflow-hidden">
              {ex.sets.map((s, i) => {
                const sk = setKey(ex.id, s.id);
                const lg = logged[sk];
                const isCurrent = i === setIdx;
                const isOptional = s.optional === true;
                return (
                  <li
                    key={s.id}
                    data-current={isCurrent}
                    className="px-4 py-3 flex items-center gap-3 text-copy"
                    style={{ background: isCurrent ? "var(--bg-3)" : undefined }}
                  >
                    <span className="numeric text-fg-faint w-6 text-micro">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="flex-1 numeric">
                      {s.targetSeconds || s.targetDistanceM
                        ? formatSetTarget(
                            lg?.done
                              ? { ...lg }
                              : {
                                  weight: s.chooseWeight ? null : s.targetWeight,
                                  rpe: s.targetRpe,
                                  seconds: s.targetSeconds,
                                  distanceM: s.targetDistanceM,
                                },
                            units,
                            { choose: t("targets.choose"), num: fmt },
                          )
                        : lg?.done
                        ? `${fmt(lg.weight)} kg × ${lg.reps}${lg.rpe ? ` @ ${fmt(lg.rpe)}` : ""}`
                        : `${s.chooseWeight ? t("targets.choose") : `${fmt(s.targetWeight)} kg`} × ${s.targetReps}${s.targetRpe ? ` @ ${fmt(s.targetRpe)}` : ""}`}
                    </span>
                    {isOptional ? (
                      <span className="text-micro text-fg-dim border hairline rounded-control px-1.5 py-0.5">
                        {t("sets.optional")}
                      </span>
                    ) : null}
                    {lg?.done ? (
                      <span className="text-fg" aria-label={t("sets.done")}>✓</span>
                    ) : isCurrent ? (
                      <span className="eyebrow text-fg">{t("sets.now")}</span>
                    ) : (
                      <span className="text-fg-faint" aria-hidden>·</span>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </ExerciseSection>

      </Container>
      </main>

      {/* Sticky CTA */}
      <div
        className="fixed left-0 right-0 bottom-0 z-40 glass glass-bar glass-bar-bottom"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
      >
        <div className="mx-auto max-w-3xl px-4 lg:px-6 pt-3 flex items-center gap-3">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => (kind === "time" ? startWork() : startRest(90))}
          >
            {kind === "time" ? t("cta.startTime") : t("cta.rest")}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-xl flex-1"
            onClick={logSet}
          >
            {t("cta.logSet")}
          </button>
        </div>
      </div>

      {/* Rest timer overlay */}
      {resting ? (
        <div
          className="fixed left-0 right-0 z-40 px-4"
          style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 112px)" }}
        >
          <div className="mx-auto max-w-3xl">
            <RestTimer
              key={resting.kind}
              kind={resting.kind}
              durationSec={resting.secs}
              onDone={() => {
                setResting(null);
                setRestAnnounce(t(resting.kind === "work" ? "workTimer.done" : "restTimer.done"));
              }}
              onSkip={() => setResting(null)}
            />
          </div>
        </div>
      ) : null}
      <p role="status" className="sr-only">{restAnnounce}</p>

      {/* Done sheet */}
      <Sheet open={doneOpen} onOpenChange={setDoneOpen}>
        <SheetContent srTitle={t("done.title")}>
          <div className="text-center pb-4">
            <SectionHeader eyebrow={t("done.eyebrow")} title={t("done.title")} className="justify-center" />
            <p className="text-fg-dim text-meta mb-6 px-2">
              {t("done.body", { sets: completedSets })}
            </p>

            <div className="grid grid-cols-3 gap-px bg-line border hairline rounded-tile overflow-hidden mb-6">
              <StatCell label={t("done.sets")} value={completedSets} />
              {sessionVolume === 0 && sessionSeconds > 0 ? (
                <StatCell label={t("done.time")} value={Math.round(sessionSeconds / 60)} suffix={units.min} />
              ) : (
                <StatCell label={t("done.volume")} value={fmt(sessionVolume)} suffix={t("units.kg")} />
              )}
              <StatCell
                label={t("done.reps")}
                value={
                  repsAwarded != null ? (
                    `+ ${repsAwarded}`
                  ) : repsFailed ? (
                    "–"
                  ) : (
                    <span aria-label={t("done.repsPending")}>…</span>
                  )
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Link href="/community" className="btn">{t("done.share")}</Link>
              <Link href="/dashboard" className="btn btn-primary">
                {t("done.toToday")}
              </Link>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Exit confirm */}
      <Sheet open={exitOpen} onOpenChange={setExitOpen}>
        <SheetContent
          title={t("exit.title")}
          description={t("exit.description")}
        >
          <div className="grid grid-cols-2 gap-3 mt-4">
            <button type="button" className="btn" onClick={() => setExitOpen(false)}>
              {t("exit.stay")}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => router.push("/dashboard")}
            >
              {t("exit.confirm")}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {youth ? null : (
      <FormCheckSheet
        open={formCheckOpen}
        onOpenChange={setFormCheckOpen}
        exerciseName={ex.name}
        context={{
          exerciseId: ex.library?.exerciseId,
          cues: ex.library?.cues,
          mistakes: ex.library?.mistakes,
          sessionId: session.id,
          setIndex: setIdx + 1,
          setId: set.id,
        }}
        onQueued={(item) =>
          setQueued((prev) => [item, ...prev.filter((p) => p.id !== item.id)])
        }
        quota={formCheckQuota}
      />
      )}
    </div>
  );
}

/**
 * Exercise header for the current set in a session. When the exercise
 * is linked to the library (`ex.library` populated via the
 * exercise_id FK on session_exercises), we render:
 *   - compact MoveKit loop when demoAssetUrl resolves
 *   - mini AnatomyFigure when the slug has no loop (coach-made exercises)
 *   - top 3 cues from the structured array (phase-synced when a loop plays)
 *   - "Se hele øvelsen →" deep-link to /train/exercises/[slug]
 *
 * The form-check «Film» CTA stays a member camera upload — it is
 * not the library loop.
 *
 * When library is null (coach typed a free-text exercise), we fall
 * back to the legacy single-cue display so nothing breaks.
 */
function ExerciseSection({
  ex,
  exIdx,
  setIdx,
  totalExercises,
  threads,
  threadCopy,
  earlierThreads,
  onOpenFormCheck,
  youth = false,
  swap,
  children,
}: {
  ex: Exercise;
  exIdx: number;
  setIdx: number;
  totalExercises: number;
  threads: FormQueueItem[];
  threadCopy: {
    eyebrow: string;
    pending: string;
    reviewed: string;
    voice: string;
    youFilmed: string;
    munkReply: string;
    earlierEyebrow: string;
    youFilmedEarlier: string;
  };
  /** Seeded threads were not filmed in this pass, so they say so (demo shows 0 logged sets). */
  earlierThreads: FormQueueItem[];
  onOpenFormCheck: () => void;
  /** MakeIt Ung: no coach contact, so no filming for Munk (spec afsnit 3). */
  youth?: boolean;
  /** "Skift øvelse", while the exercise can still be swapped. */
  swap?: ReactNode;
  /** The current set's targets and logging, right under the lift name. */
  children: ReactNode;
}) {
  const t = useTranslations("Session.exercise");
  const lib = ex.library;
  const figureView = lib ? dominantView(lib) : "front";
  const demoAssetUrl = lib
    ? resolveSessionDemoAssetUrl(lib.demoAssetUrl, lib.slug)
    : null;
  const phases = lib?.phases ?? [];
  const [activePhaseIdx, setActivePhaseIdx] = useState<number | null>(null);
  const handlePhaseChange = useCallback((idx: number) => {
    setActivePhaseIdx(idx);
  }, []);
  // Show 3 cues inline — keep the page focused on the active set,
  // not on reading. The full list lives on the detail page.
  const inlineCues = lib?.cues.slice(0, 3) ?? [];
  const overflowCues = lib ? lib.cues.length - inlineCues.length : 0;
  const cuePhaseMap = useMemo(
    () => buildCuePhaseMap(inlineCues.length, phases.length),
    [inlineCues.length, phases.length],
  );

  // Name and set count first, then the logging (children), then the
  // demo, cues and form check: on a phone the current set's target
  // used to sit ~1000px down, below the guidance.
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-title">
            {ex.name}
          </h1>
          <p className="mt-2 text-meta text-fg-dim tabular">
            {t("position", { current: exIdx + 1, total: totalExercises })}
          </p>
          {ex.swappedFrom ? (
            <p className="mt-1 text-meta text-fg-dim">{t("swappedFrom", { lift: ex.swappedFrom })}</p>
          ) : null}
          {/* The program's own note ("8 pr. ben"), unless the library list below says it. */}
          {lib && ex.cue && !lib.cues.includes(ex.cue) ? <p className="mt-2 text-meta">{ex.cue}</p> : null}
          {swap}
        </div>
        <div className="text-right shrink-0">
          <div className="numeric text-title">
            {setIdx + 1}
            <span className="text-fg-dim text-copy">/{ex.sets.length}</span>
          </div>
          <div className="eyebrow">{t("sets")}</div>
        </div>
      </div>

      {children}

      <section className="surface-2 p-5 lg:p-7">
        {lib ? (
          <div className="flex gap-4">
            {demoAssetUrl ? (
              <SessionExerciseDemo
                demoAssetUrl={demoAssetUrl}
                phases={phases}
                onPhaseChange={handlePhaseChange}
                label={t("demoAria", { lift: ex.name })}
                playLabel={t("demoPlay")}
                pauseLabel={t("demoPause")}
                eyebrow={t("demo")}
              />
            ) : (
              <Link
                href={`/train/exercises/${lib.slug}`}
                className="shrink-0 lift rounded-tile border hairline bg-(--inset) p-1.5"
                aria-label={t("openDetails")}
              >
                <AnatomyFigure
                  view={figureView}
                  primary={lib.primaryMuscles}
                  secondary={lib.secondaryMuscles}
                  tertiary={lib.tertiaryMuscles}
                  style={{ width: 56, height: 112 }}
                />
              </Link>
            )}

            <div className="min-w-0 flex-1 space-y-3">
              {inlineCues.length > 0 ? (
                <ol className="space-y-1.5">
                  {inlineCues.map((cue, i) => {
                    const isActive =
                      demoAssetUrl != null &&
                      activePhaseIdx != null &&
                      cuePhaseMap[i] === activePhaseIdx;
                    return (
                      <li
                        key={i}
                        data-active={isActive}
                        className={`flex gap-2 text-copy pl-2 -ml-2 border-l-2 transition-colors duration-200 ${
                          isActive ? "border-l-fg text-fg" : "border-l-transparent"
                        }`}
                      >
                        <span
                          className={` shrink-0 text-micro mt-0.5 ${
   isActive ? "text-fg" : "text-fg-faint"
   }`}
                        >
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span>{cue}</span>
                      </li>
                    );
                  })}
                </ol>
              ) : null}

              <div className="flex items-center gap-2 flex-wrap">
                <PrimaryMuscleTags muscles={lib.primaryMuscles} />
                <Link
                  href={`/train/exercises/${lib.slug}`}
                  className="ml-auto inline-flex min-h-11 items-center text-meta text-fg-dim hover:text-fg transition-colors"
                >
                  {t("seeFull")}
                </Link>
              </div>
            </div>
          </div>
        ) : ex.cue ? (
          // Legacy fallback — single cue line for free-text exercises
          <p className="text-meta text-fg-dim">
            {ex.cue}
          </p>
        ) : null}

        {youth ? null : (
        <button
          type="button"
          data-form-film-cta=""
          data-form-set={setIdx + 1}
          onClick={onOpenFormCheck}
          className="mt-4 w-full min-h-11 text-left flex items-start gap-3 px-4 py-3 touch-app border hairline-strong rounded-tile text-fg hover:bg-bg-3 transition-colors duration-200 ease-out overflow-x-clip"
        >
          <Camera {...ICON} className="size-5 mt-0.5 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-copy">{t("formCheck", { set: setIdx + 1 })}</span>
              <span className="text-micro shrink-0">
                {t("duration")}
              </span>
            </span>
            <span className="block text-meta text-fg-dim mt-0.5 break-words">
              {t("formCheckSub", { lift: ex.name })}
              {overflowCues > 0 ? t("moreCues", { count: overflowCues }) : null}
            </span>
          </span>
        </button>
        )}

        <FormCheckThread
          items={threads}
          copy={threadCopy}
        />
        <FormCheckThread
          items={earlierThreads.filter((e) => !threads.some((i) => i.id === e.id))}
          copy={{
            ...threadCopy,
            eyebrow: threadCopy.earlierEyebrow,
            youFilmed: threadCopy.youFilmedEarlier,
          }}
        />
      </section>
    </>
  );
}
