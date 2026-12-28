"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { intlLocaleTag } from "@/i18n/config";
import { formatNumber } from "@/lib/utils";
import type { DailyCheckIn } from "@/lib/data/nutrition-checkin";
import { quickLogAction } from "@/app/(app)/nutrition/actions";
import LogMealButton from "@/app/(app)/nutrition/LogMealButton";
import ConfirmSheet from "@/components/ui/ConfirmSheet";

/**
 * Daily check-in card. Renders only when there's a meal to surface
 * for the active or next slot. Three quick paths:
 *   - "Som planlagt" → quickLog with status=eaten, no photo
 *   - "Med foto"     → opens the existing log sheet (LogMealButton)
 *   - "Sprunget over" → quickLog with status=skipped
 *
 * Returns null when state is "no-plan" so the card is a no-op on
 * pages that include it before the member has generated a plan.
 */
export default function DailyCheckInCard({
  checkin,
  variant = "full",
  hideNumbers = false,
}: {
  checkin: DailyCheckIn;
  /** "Vis ikke kalorier og vægt" (spec §S). */
  hideNumbers?: boolean;
  /** "compact" drops the meal description for tighter dashboard placement */
  variant?: "full" | "compact";
}) {
  const t = useTranslations("Nutrition.checkIn");
  const ts = useTranslations("Nutrition.slotLabels");
  const [pending, startTransition] = useTransition();
  const [skipOpen, setSkipOpen] = useState(false);
  const tag = intlLocaleTag(useLocale());
  const fmt = (n: number | null) => (n == null ? "-" : formatNumber(n, tag));

  if (checkin.state === "no-plan" || !checkin.slot) return null;

  const isActionable = checkin.state === "due" && checkin.meal !== null;
  const showCelebration = checkin.state === "logged" || checkin.state === "skipped";

  function handleQuickLog(status: "eaten" | "skipped") {
    if (pending || !checkin.slot) return;
    const fd = new FormData();
    if (checkin.meal?.id) fd.set("mealId", checkin.meal.id);
    fd.set("loggedForDate", checkin.dateIso);
    fd.set("loggedForSlot", checkin.slot);
    fd.set("status", status);
    startTransition(async () => {
      await quickLogAction(fd);
    });
  }

  const slotLabel = ts(checkin.slot);
  const headline = headlineFor(checkin, t, ts);

  return (
    <>
    <article
      data-domain="food"
      className="surface-2 overflow-hidden"
      style={{
        borderColor: isActionable ? "var(--line-bright)" : undefined,
      }}
    >
      <div className="px-5 py-4 flex items-start gap-4">
        <span
          aria-hidden
          className={isActionable ? "pulse-dot mt-1.5" : "size-2 rounded-full bg-fg/40 mt-1.5"}
        />
        <div className="flex-1 min-w-0">
          <div className="eyebrow eyebrow-domain mb-1.5 flex items-center gap-2 flex-wrap">
            <span>{t("eyebrow")}</span>
            <span aria-hidden className="text-fg-faint">·</span>
            <span>
              {checkin.slotWindow
                ? t("slotWindow", { slot: slotLabel, window: checkin.slotWindow })
                : t("slotNoWindow", { slot: slotLabel })}
            </span>
            {checkin.mealsToday > 0 ? (
              <>
                <span aria-hidden className="text-fg-faint">·</span>
                <span className="numeric">
                  {t("loggedToday", { logged: checkin.loggedToday, total: checkin.mealsToday })}
                </span>
              </>
            ) : null}
          </div>
          <h3 className="font-display text-card mb-1">
            {headline}
          </h3>
          {variant === "full" && checkin.meal?.description ? (
            <p className="text-fg-dim text-copy">
              {checkin.meal.description}
            </p>
          ) : null}
        </div>
      </div>

      {/* Macro pill — only when there's a meal to show */}
      {variant === "full" && checkin.meal ? (
        <div className="px-5 pb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-micro">
          {hideNumbers ? null : (
            <>
              <span className="text-fg-dim">
                {t("kcal", { value: fmt(checkin.meal.estKcal) })}
              </span>
              <span className="text-fg-faint" aria-hidden>·</span>
            </>
          )}
          <span className="text-fg-dim">
            {t("protein", { value: fmt(checkin.meal.estProteinG) })}
          </span>
          <span className="text-fg-faint" aria-hidden>·</span>
          <span className="text-fg-dim">
            {t("prep", { value: checkin.meal.prepMinutes ?? "-" })}
          </span>
        </div>
      ) : null}

      {/* Actions */}
      <div className="border-t hairline px-3 py-2 flex items-center gap-1 flex-wrap">
        {isActionable ? (
          <>
            <button
              type="button"
              onClick={() => handleQuickLog("eaten")}
              aria-disabled={pending}
              className="btn btn-primary btn-sm"
            >
              {pending ? t("logging") : t("asPlanned")}
            </button>
            {checkin.meal ? (
              <LogMealButton
                mealId={checkin.meal.id}
                mealTitle={checkin.meal.title}
                slot={checkin.meal.slot}
                dateIso={checkin.dateIso}
              />
            ) : null}
            <button
              type="button"
              onClick={() => {
                if (!pending) setSkipOpen(true);
              }}
              aria-disabled={pending}
              className="btn btn-ghost btn-sm"
            >
              {t("skipped")}
            </button>
            <Link href="/nutrition" className="btn btn-ghost btn-sm ml-auto">
              {t("fullPlan")}
            </Link>
          </>
        ) : showCelebration ? (
          <>
            <span className="px-3 py-2 text-micro text-fg-dim">
              {checkin.state === "skipped"
                ? t("skippedNote", { slot: slotLabel })
                : t("loggedNote", { slot: slotLabel })}
            </span>
            <Link href="/nutrition" className="btn btn-ghost btn-sm ml-auto">
              {t("fullPlan")}
            </Link>
          </>
        ) : (
          <>
            <span className="px-3 py-2 text-micro text-fg-dim">
              {t("nextNote", { slot: slotLabel, window: checkin.slotWindow ?? "" })}
            </span>
            <Link href="/nutrition" className="btn btn-ghost btn-sm ml-auto">
              {t("fullPlan")}
            </Link>
          </>
        )}
      </div>
    </article>
    <ConfirmSheet
      open={skipOpen}
      onOpenChange={setSkipOpen}
      title={t("skipConfirm")}
      confirmLabel={t("skipConfirmCta")}
      onConfirm={() => handleQuickLog("skipped")}
    />
    </>
  );
}

function headlineFor(
  c: DailyCheckIn,
  t: ReturnType<typeof useTranslations<"Nutrition.checkIn">>,
  ts: ReturnType<typeof useTranslations<"Nutrition.slotLabels">>,
): string {
  if (!c.slot) return t("headlineNoMeal");
  if (c.state === "skipped") return t("headlineSkipped");
  if (c.state === "logged") return c.meal?.title ?? t("headlineLogged");
  if (c.state === "upcoming") {
    return c.meal?.title
      ? t("headlineNextMeal", { title: c.meal.title })
      : t("headlineNextSlot", { slot: ts(c.slot) });
  }
  // due
  return c.meal?.title ?? t("headlineDue");
}
