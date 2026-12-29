"use client";

import { useState, useRef, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { useTranslations } from "next-intl";
import Logo from "@/components/Logo";
import Container from "@/components/Container";
import PlanGenerationOverlay from "@/components/nutrition/PlanGenerationOverlay";
import SectionHeader from "@/components/ui/SectionHeader";
import { cn } from "@/lib/utils";
import {
  isNextRedirectError,
  nextRedirectPath,
} from "@/lib/programs/start-program-error";
import {
  LIFT_KEYS,
  liftAnswerToOneRm,
  type LiftAnswerMode,
  type LiftKey,
} from "@/lib/programs/one-rm";
import { completeOnboardingAction } from "./actions";

type Goal = "strength" | "hypertrophy" | "hybrid" | "deadlift_spec" | "balanced";
type Level = "beginner" | "intermediate" | "advanced";
type Equip = "full" | "home_rack" | "minimal";

const GOAL_IDS: Goal[] = ["strength", "hypertrophy", "hybrid", "deadlift_spec"];
const LEVEL_IDS: Level[] = ["beginner", "intermediate", "advanced"];
const EQUIP_IDS: Equip[] = ["full", "home_rack", "minimal"];

const FREQ_OPTS = [3, 4, 5] as const;
const LIFT_MODES: LiftAnswerMode[] = ["max", "set", "none"];

type LiftAnswer = { mode: LiftAnswerMode | null; max: string; setKg: string; setReps: string };
const EMPTY_ANSWER: LiftAnswer = { mode: null, max: "", setKg: "", setReps: "" };

/** Demo (and a fast connected write) can finish in the same tick.
 *  Keep the overlay up long enough that DONE never looks like a no-op. */
const MIN_PENDING_MS = 800;

export default function OnboardingClient({
  memberHandle,
  err,
  balancedAvailable = false,
}: {
  memberHandle: string;
  err?: string;
  /** The program behind "Balanceret sundhed" is published. */
  balancedAvailable?: boolean;
}) {
  const t = useTranslations("Onboarding");
  const [step, setStep] = useState(
    err === "save" || err === "auth" || err === "gen" || err === "freq"
      ? 3
      : err === "lifts"
        ? 2
        : 1,
  );
  const [goal, setGoal] = useState<Goal | null>(null);
  const [level, setLevel] = useState<Level | null>(null);
  const [freq, setFreq] = useState<number>(4);
  const [equip, setEquip] = useState<Equip | null>(null);
  const [lifts, setLifts] = useState<Record<LiftKey, LiftAnswer>>({
    squat: EMPTY_ANSWER,
    bench: EMPTY_ANSWER,
    deadlift: EMPTY_ANSWER,
    ohp: EMPTY_ANSWER,
  });
  const [pending, setPending] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const totalSteps = 3;
  // Balanceret sundhed has no fixed kilos, so step 2 (the lifts) is skipped.
  const skipLifts = goal === "balanced";
  const shownTotal = skipLifts ? totalSteps - 1 : totalSteps;
  const shownStep = skipLifts && step === totalSteps ? shownTotal : step;
  const goalIds: Goal[] = balancedAvailable ? ["balanced", ...GOAL_IDS] : GOAL_IDS;
  const canNext1 = goal && level && equip;
  // Every lift needs an answer, "har ikke løftet det" included.
  const canNext2 = LIFT_KEYS.every((k) => liftAnswerToOneRm(lifts[k]) !== undefined);

  async function runComplete() {
    if (pending) return;
    const form = formRef.current;
    if (!form) return;

    // flushSync so the overlay paints before the server action starts.
    // A form-status hook can look idle for the rest of a long write.
    const startedAt = Date.now();
    flushSync(() => {
      setPending(true);
    });

    async function finish(path: string) {
      const wait = MIN_PENDING_MS - (Date.now() - startedAt);
      if (wait > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, wait));
      }
      window.location.assign(path);
    }

    try {
      await completeOnboardingAction(new FormData(form));
      await finish("/dashboard");
    } catch (error) {
      if (isNextRedirectError(error)) {
        await finish(nextRedirectPath(error) ?? "/dashboard");
        return;
      }
      console.error("[OnboardingClient] completeOnboardingAction failed", error);
      await finish("/onboarding?err=gen");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step !== totalSteps) return;
    void runComplete();
  }

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Top bar */}
      <header className="safe-top sticky top-0 z-30 glass glass-bar">
        <Container className="h-14 flex items-center justify-between gap-3">
          <Logo />
          <div className="flex items-center gap-3">
            <span className="text-micro text-fg-faint">
              {shownStep} / {shownTotal}
            </span>
          </div>
        </Container>
        <div className="h-1 bg-(--inset) overflow-hidden">
          <div
            className="h-full bg-fg transition-all duration-500"
            style={{ width: `${(shownStep / shownTotal) * 100}%` }}
          />
        </div>
      </header>

      <form
        ref={formRef}
        action={completeOnboardingAction}
        onSubmit={handleSubmit}
        aria-busy={pending}
        className="flex-1 flex flex-col"
      >
        {/* Persisted state across step navigation. Step 1's radio inputs only
            render when step === 1, so without these the form would submit
            blank goal/experience/equipment when the user clicks Generér on
            step 3. Frequency already had a hidden input below; pulled that
            up here for consistency. Same for 1RMs from step 2. */}
        <input type="hidden" name="goal" value={goal ?? ""} />
        <input type="hidden" name="experience" value={level ?? ""} />
        <input type="hidden" name="equipment" value={equip ?? ""} />
        <input type="hidden" name="frequency" value={freq} />
        {LIFT_KEYS.flatMap((k) => [
          <input key={`${k}Mode`} type="hidden" name={`${k}Mode`} value={lifts[k].mode ?? ""} />,
          <input key={`${k}Max`} type="hidden" name={`${k}Max`} value={lifts[k].max} />,
          <input key={`${k}SetKg`} type="hidden" name={`${k}SetKg`} value={lifts[k].setKg} />,
          <input key={`${k}SetReps`} type="hidden" name={`${k}SetReps`} value={lifts[k].setReps} />,
        ])}

        <Container size="narrow" className="py-8 lg:py-14 flex-1 space-y-10 pb-28 lg:pb-10">
          {err === "goal" || err === "level" || err === "equip" ? (
            <Banner>{t("step1.errorBanner")}</Banner>
          ) : null}
          {err === "save" ? <Banner>{t("step3.errorSave")}</Banner> : null}
          {err === "auth" ? <Banner>{t("step3.errorAuth")}</Banner> : null}
          {err === "gen" ? <Banner>{t("step3.errorGen")}</Banner> : null}
          {err === "freq" ? <Banner>{t("step3.errorFreq")}</Banner> : null}
          {err === "lifts" ? <Banner>{t("step2.errorBanner")}</Banner> : null}

          {step === 1 ? (
            <>
              <Intro
                eyebrow={t("step1.introEyebrow", { handle: memberHandle })}
                title={t("step1.introTitle")}
                sub={t("step1.introSub")}
              />

              <Section eyebrow={t("step1.goalEyebrow")} title={t("step1.goalTitle")}>
                <Grid>
                  {goalIds.map((id) => (
                    <Choice
                      key={id}
                      name="goal"
                      value={id}
                      checked={goal === id}
                      onCheck={() => setGoal(id)}
                      title={t(`goals.${id}.title`)}
                      sub={t(`goals.${id}.sub`)}
                      busy={pending}
                    />
                  ))}
                </Grid>
              </Section>

              <Section title={t("step1.levelTitle")}>
                <Grid>
                  {LEVEL_IDS.map((id) => (
                    <Choice
                      key={id}
                      name="experience"
                      value={id}
                      checked={level === id}
                      onCheck={() => setLevel(id)}
                      title={t(`levels.${id}.title`)}
                      sub={t(`levels.${id}.sub`)}
                      busy={pending}
                    />
                  ))}
                </Grid>
              </Section>

              <Section title={t("step1.freqTitle")}>
                {/* Real radios, like the Mål/Niveau/Udstyr questions above:
                    plain buttons carried the selection in a CSS class only,
                    so a screen reader could not tell which one was chosen.
                    The input is sr-only — the .pill[data-active] look is
                    unchanged. The hidden `frequency` field at the top of the
                    form comes first in the form and stays the submitted
                    value, exactly as for goal/experience/equipment. */}
                <div className="grid grid-cols-3 gap-2">
                  {FREQ_OPTS.map((f) => (
                    <label
                      key={f}
                      data-active={freq === f}
                      className={cn(
                        "pill touch-app h-12 cursor-pointer",
                        // The input is sr-only, so the global *:focus-visible
                        // ring would land on a clipped 1px box — put it on the
                        // pill instead. Same outline tokens, focus only.
                        "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg",
                        pending && "pointer-events-none opacity-60",
                      )}
                    >
                      <input
                        type="radio"
                        name="frequency"
                        value={f}
                        checked={freq === f}
                        onChange={() => {
                          if (!pending) setFreq(f);
                        }}
                        aria-disabled={pending}
                        className="sr-only"
                      />
                      {t("freqOption", { days: f })}
                    </label>
                  ))}
                </div>
              </Section>

              <Section eyebrow={t("step1.equipEyebrow")} title={t("step1.equipTitle")}>
                {goal === "balanced" && equip && equip !== "full" ? (
                  <p role="status" className="mb-3 text-meta text-fg-dim">
                    {t("step1.balancedEquipment")}
                  </p>
                ) : null}
                <Grid>
                  {EQUIP_IDS.map((id) => (
                    <Choice
                      key={id}
                      name="equipment"
                      value={id}
                      checked={equip === id}
                      onCheck={() => setEquip(id)}
                      title={t(`equipment.${id}.title`)}
                      sub={t(`equipment.${id}.sub`)}
                      busy={pending}
                    />
                  ))}
                </Grid>
              </Section>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <Intro
                eyebrow={t("step2.introEyebrow")}
                title={t("step2.introTitle")}
                sub={t("step2.introSub")}
              />

              <div className="card-bleed space-y-3">
                {LIFT_KEYS.map((k) => (
                  <LiftCard
                    key={k}
                    lift={k}
                    answer={lifts[k]}
                    onChange={(next) => setLifts((prev) => ({ ...prev, [k]: next }))}
                    busy={pending}
                  />
                ))}
              </div>

              <p className="text-meta text-fg-faint">
                {t("step2.footnote")}
              </p>
            </>
          ) : null}

          {step === 3 ? (
            <>
              <Intro
                eyebrow={t("step3.introEyebrow")}
                title={t("step3.introTitle")}
                sub={t("step3.introSub")}
              />

              <label className="block">
                <span className="eyebrow block mb-2">{t("step3.injuriesLabel")}</span>
                <textarea
                  name="injuries"
                  rows={4}
                  readOnly={pending}
                  className="field py-3 min-h-[120px] resize-none w-full"
                  placeholder={t("step3.injuriesPlaceholder")}
                />
              </label>

              <Summary
                goal={goal}
                level={level}
                freq={freq}
                equip={equip}
              />

              <p className="text-meta text-fg-faint">
                {t("step3.footnote")}
              </p>
              <p className="text-meta text-fg-faint">
                {t("step3.submitTiming")}
              </p>
            </>
          ) : null}
        </Container>

        {/* Sticky on mobile so DONE stays tappable; static on desktop so
            NEXT does not cover GOAL cards. Content has pb-28 on small
            screens to keep the last cards above the bar. */}
        <div
          className="sticky bottom-0 lg:static z-30 glass glass-bar glass-bar-bottom lg:border-t-0 lg:bg-transparent lg:backdrop-filter-none"
          style={{ paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)" }}
        >
          <Container size="narrow" className="pt-3 flex items-center gap-3">
            <OnboardingNav
              step={step}
              totalSteps={totalSteps}
              canNext1={!!canNext1}
              canNext2={canNext2}
              pending={pending}
              onBack={() => {
                if (!pending) setStep(step - (skipLifts ? 2 : 1));
              }}
              onNext={() => {
                if (!pending) setStep(step + (skipLifts ? 2 : 1));
              }}
              onDone={() => void runComplete()}
            />
          </Container>
        </div>
        <PlanGenerationOverlay
          pending={pending}
          namespace="Onboarding.programOverlay"
        />
      </form>
    </div>
  );
}

function OnboardingNav({
  step,
  totalSteps,
  canNext1,
  canNext2,
  pending,
  onBack,
  onNext,
  onDone,
}: {
  step: number;
  totalSteps: number;
  canNext1: boolean;
  canNext2: boolean;
  pending: boolean;
  onBack: () => void;
  onNext: () => void;
  onDone: () => void;
}) {
  const t = useTranslations("Onboarding");

  return (
    <>
      {step > 1 ? (
        <button
          type="button"
          className="btn"
          onClick={onBack}
          aria-disabled={pending}
        >
          {t("nav.back")}
        </button>
      ) : null}
      {step < totalSteps ? (
        <button
          key="onboarding-next"
          type="button"
          className="btn btn-primary btn-xl flex-1"
          onClick={onNext}
          disabled={(step === 1 && !canNext1) || (step === 2 && !canNext2)}
          aria-disabled={pending}
        >
          {t("nav.next")}
        </button>
      ) : (
        <button
          key="onboarding-done"
          type="button"
          onClick={onDone}
          aria-disabled={pending}
          aria-busy={pending}
          className="btn btn-primary btn-xl flex-1 aria-disabled:opacity-60"
        >
          {pending ? (
            <>
              <span className="inline-block size-2 rounded-full bg-current animate-pulse mr-2" />
              {t("nav.submitting")}
            </>
          ) : (
            t("nav.submit")
          )}
        </button>
      )}
    </>
  );
}

/* ------------------- atoms ------------------- */

function Intro({ eyebrow, title, sub }: { eyebrow: string; title: string; sub: string }) {
  return (
    <div>
      <div className="eyebrow mb-3">{eyebrow}</div>
      <h1 className="font-display text-title mb-4">
        {title}
      </h1>
      <p className="text-fg-dim text-copy max-w-md">{sub}</p>
    </div>
  );
}

function Section({ eyebrow, title, children }: { eyebrow?: string; title: string; children: React.ReactNode }) {
  return (
    <section>
      <SectionHeader eyebrow={eyebrow} title={title} />
      {children}
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="card-bleed grid grid-cols-1 md:grid-cols-2 gap-3">{children}</div>;
}

function Choice({
  name, value, checked, onCheck, title, sub, busy,
}: {
  name: string;
  value: string;
  checked: boolean;
  onCheck: () => void;
  title: string;
  sub: string;
  busy?: boolean;
}) {
  return (
    <label
      className={cn(
        "surface-2 p-5 cursor-pointer touch-app block lift",
        busy && "pointer-events-none opacity-60",
      )}
      style={{
        background: checked ? "var(--bg-3)" : undefined,
        borderColor: checked ? "var(--line-bright)" : undefined,
      }}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => {
          if (!busy) onCheck();
        }}
        aria-disabled={busy}
        className="sr-only"
      />
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "size-5 rounded-full border shrink-0 mt-0.5",
            checked ? "bg-fg border-fg" : "border-line-strong"
          )}
          aria-hidden
        />
        <div>
          <div className="font-display text-section mb-1">{title}</div>
          <div className="text-meta text-fg-dim">{sub}</div>
        </div>
      </div>
    </label>
  );
}

function NumField({
  label, placeholder, value, onChange, busy, unit = "kg", step = "2.5", max = "600",
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  busy?: boolean;
  unit?: string;
  step?: string;
  max?: string;
}) {
  return (
    <label className="block">
      <span className="eyebrow block mb-2">{label}</span>
      <div className="relative">
        <input
          type="number"
          step={step}
          min="0"
          max={max}
          inputMode={step === "1" ? "numeric" : "decimal"}
          readOnly={busy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="field text-section numeric pr-10"
          placeholder={placeholder}
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-micro text-fg-faint">
          {unit}
        </span>
      </div>
    </label>
  );
}

function LiftCard({
  lift, answer, onChange, busy,
}: {
  lift: LiftKey;
  answer: LiftAnswer;
  onChange: (next: LiftAnswer) => void;
  busy?: boolean;
}) {
  const t = useTranslations("Onboarding.step2");
  const estimate = answer.mode === "set" ? liftAnswerToOneRm(answer) : undefined;
  const set = (patch: Partial<LiftAnswer>) => {
    if (!busy) onChange({ ...answer, ...patch });
  };
  return (
    <fieldset className="surface-2 p-5 space-y-3">
      <legend className="sr-only">{t(lift)}</legend>
      <div className="font-display text-section" aria-hidden>
        {t(lift)}
      </div>
      {/* Same sr-only radio in a pill as the frequency question. */}
      <div className="grid grid-cols-3 gap-2">
        {LIFT_MODES.map((mode) => (
          <label
            key={mode}
            data-active={answer.mode === mode}
            className={cn(
              "pill touch-app min-h-12 h-auto py-2 cursor-pointer text-center leading-tight",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg",
              busy && "pointer-events-none opacity-60",
            )}
          >
            <input
              type="radio"
              name={`${lift}-mode-ui`}
              value={mode}
              checked={answer.mode === mode}
              onChange={() => set({ mode })}
              aria-disabled={busy}
              className="sr-only"
            />
            {t(`mode.${mode}`)}
          </label>
        ))}
      </div>
      {answer.mode === "max" ? (
        <NumField label={t("maxLabel")} placeholder="-" value={answer.max} onChange={(max) => set({ max })} busy={busy} />
      ) : null}
      {answer.mode === "set" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumField label={t("setKgLabel")} placeholder="-" value={answer.setKg} onChange={(setKg) => set({ setKg })} busy={busy} />
            <NumField
              label={t("setRepsLabel")}
              placeholder="-"
              value={answer.setReps}
              onChange={(setReps) => set({ setReps })}
              busy={busy}
              unit={t("repsUnit")}
              step="1"
              max="10"
            />
          </div>
          <p className="text-meta text-fg-dim numeric" aria-live="polite">
            {estimate != null ? t("estimate", { kg: estimate }) : t("setHint")}
          </p>
        </>
      ) : null}
      {answer.mode === "none" ? <p className="text-meta text-fg-dim">{t("noneHint")}</p> : null}
    </fieldset>
  );
}

function Banner({ children }: { children: React.ReactNode }) {
  return (
    <div className="surface-2 rounded-tile px-4 py-3 text-copy">
      · {children}
    </div>
  );
}

function Summary({
  goal, level, freq, equip,
}: {
  goal: Goal | null;
  level: Level | null;
  freq: number;
  equip: Equip | null;
}) {
  const t = useTranslations("Onboarding");
  const rows = [
    { k: t("summary.goal"),  v: goal ? t(`goals.${goal}.title`) : "-" },
    { k: t("summary.level"), v: level ? t(`levels.${level}.title`) : "-" },
    { k: t("summary.freq"),  v: t("freqOption", { days: freq }) },
    { k: t("summary.equip"), v: equip ? t(`equipment.${equip}.title`) : "-" },
  ];
  return (
    <ul className="surface-2 card-bleed divide-y hairline overflow-hidden">
      {rows.map((r) => (
        <li key={r.k} className="px-4 py-3 flex items-center gap-4 text-copy">
          <span className="eyebrow w-24 shrink-0">{r.k}</span>
          <span className="flex-1">{r.v}</span>
        </li>
      ))}
    </ul>
  );
}
