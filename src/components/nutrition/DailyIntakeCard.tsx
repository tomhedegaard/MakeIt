import { getLocale, getTranslations } from "next-intl/server";
import { intlLocaleTag } from "@/i18n/config";
import { formatNumber } from "@/lib/utils";
import Progress from "@/components/ui/Progress";
import ProgressArc from "@/components/ui/ProgressArc";
import Link from "next/link";
import type { DailyIntake } from "@/lib/data/nutrition-intake";

type T = Awaited<ReturnType<typeof getTranslations<"Nutrition.intake">>>;

/**
 * Today's intake vs. target — calories + protein, each with the shared
 * mos progress bar. Fed by getDailyIntake(). When no target exists the
 * arc stays an empty track and the card asks the member to set a ramme.
 * The off-plan portion of the total is called out so the member sees
 * how much came from "Spiste noget andet" logs.
 */
export default async function DailyIntakeCard({
  intake,
  hideNumbers = false,
}: {
  intake: DailyIntake;
  /** "Vis ikke kalorier og vægt" (spec §S): protein only. */
  hideNumbers?: boolean;
}) {
  const t = await getTranslations("Nutrition.intake");
  const tag = intlLocaleTag(await getLocale());
  const fmt = (n: number) => formatNumber(n, tag);
  const {
    consumedKcal,
    consumedProtein,
    consumedCarbs = 0,
    consumedFat = 0,
    targetKcal,
    targetProtein,
    offPlanKcal,
    offPlanProtein,
  } = intake;

  return (
    // Unframed: /nutrition puts it in one card with the weigh-in.
    <article className="p-5 lg:p-6">
      <div className="eyebrow mb-4">{t("eyebrow")}</div>

      {/* The day's one hero number, framed by its arc. Without a target the
          arc is an empty track, as the bar was. */}
      {hideNumbers ? null : (
        <ProgressArc
          className="mb-6"
          value={targetKcal ? Math.min(consumedKcal, targetKcal) : 0}
          max={targetKcal ?? 0}
          label={t("kcal")}
          valueText={targetKcal ? t("progress", { consumed: fmt(consumedKcal), target: fmt(targetKcal), unit: "kcal" }) : undefined}
        >
          <div className="numeric text-hero lit">{fmt(consumedKcal)}</div>
          <div className="text-micro text-fg-dim">
            {targetKcal ? `/ ${fmt(targetKcal)} ` : null}kcal
          </div>
        </ProgressArc>
      )}
      <Metric t={t} fmt={fmt} label={t("protein")} unit="g" consumed={consumedProtein} target={targetProtein} />
      {hideNumbers ? null : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Metric t={t} fmt={fmt} label={t("carbs")} unit="g" consumed={consumedCarbs} target={null} />
          <Metric t={t} fmt={fmt} label={t("fat")} unit="g" consumed={consumedFat} target={null} />
        </div>
      )}

      {!targetKcal && !targetProtein ? (
        <p className="mt-4 text-meta text-fg-dim">
          {t("noTarget")}{" "}
          <Link href="/nutrition/setup" className="underline underline-offset-2">
            {t("setTarget")}
          </Link>
        </p>
      ) : null}

      {offPlanKcal > 0 && !hideNumbers ? (
        <p className="text-meta text-fg-dim mt-4">
          {t("offPlan")}{" "}
          <span className="numeric text-fg-body">{fmt(offPlanKcal)} kcal</span>
          {" · "}
          <span className="numeric text-fg-body">
            {t("offPlanProtein", { protein: fmt(offPlanProtein) })}
          </span>
        </p>
      ) : null}
    </article>
  );
}

function Metric({
  t,
  fmt,
  label,
  unit,
  consumed,
  target,
}: {
  t: T;
  fmt: (n: number) => string;
  label: string;
  unit: string;
  consumed: number;
  target: number | null;
}) {
  return (
    <div>
      <div className="text-meta text-fg-dim">{label}</div>
      <div className="font-display text-section mt-1 numeric">
        {fmt(consumed)}
        {target != null ? (
          <span className="text-fg-dim text-copy"> / {fmt(target)}</span>
        ) : null}
        <span className="text-fg-dim text-meta"> {unit}</span>
      </div>
      {target != null && target > 0 ? (
        <Progress
          className="mt-2"
          value={Math.min(consumed, target)}
          max={target}
          label={label}
          valueText={t("progress", { consumed: fmt(consumed), target: fmt(target), unit })}
        />
      ) : (
        <div className="mt-2 h-1 bg-line" aria-hidden />
      )}
    </div>
  );
}
