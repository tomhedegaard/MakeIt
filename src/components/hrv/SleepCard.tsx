"use client";

import { useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { logLifestyleEvent } from "@/app/(app)/hrv/lifestyle-actions";
import SectionHeader from "@/components/ui/SectionHeader";
import { hoursBetween, sleepSummary } from "@/lib/hrv/sleep";

type Night = { date: string; hours: number; bed?: string; wake?: string };

/**
 * Sleep for everyone, wearable or not (report change 7). The member logs
 * when they went to bed and got up; the card shows the night's length and,
 * over the last week, how steady the wake-up time is. No score, no streak.
 */
export default function SleepCard({ nights, today }: { nights: Night[]; today: string }) {
  const t = useTranslations("Hrv.sleep");
  const format = useFormatter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState(false);
  const logged = nights.find((n) => n.date === today);
  const [bed, setBed] = useState(logged?.bed ?? "");
  const [wake, setWake] = useState(logged?.wake ?? "");

  const tonight = bed && wake ? { date: today, hours: hoursBetween(bed, wake), bed, wake } : logged;
  const week = sleepSummary([...(tonight ? [tonight] : []), ...nights.filter((n) => n.date !== today)]);
  const num = (n: number) => format.number(n, { maximumFractionDigits: 1 });

  function save(nextBed: string, nextWake: string) {
    setBed(nextBed);
    setWake(nextWake);
    if (!nextBed || !nextWake) return;
    setError(false);
    startTransition(async () => {
      const res = await logLifestyleEvent("sleep_hours", {
        hours: hoursBetween(nextBed, nextWake),
        bed: nextBed,
        wake: nextWake,
      });
      if (!res.ok) setError(true);
    });
  }

  return (
    <section className="surface-2 p-5 lg:p-7 space-y-5" data-sleep-card>
      <SectionHeader eyebrow={t("eyebrow")} title={t("title")} />

      <div className="flex flex-wrap items-end gap-4">
        <label className="space-y-2">
          <div className="eyebrow">{t("bed")}</div>
          <input type="time" value={bed} onChange={(e) => save(e.target.value, wake)} className="input w-32" />
        </label>
        <label className="space-y-2">
          <div className="eyebrow">{t("wake")}</div>
          <input type="time" value={wake} onChange={(e) => save(bed, e.target.value)} className="input w-32" />
        </label>
        {tonight ? (
          <p className="text-section numeric pb-1" aria-live="polite" data-sleep-hours aria-busy={pending}>
            {t("hours", { value: num(tonight.hours) })}
          </p>
        ) : null}
      </div>

      {week && week.nights > 1 ? (
        <p className="text-copy text-fg-dim" data-sleep-week>
          {t("week", { nights: week.nights, avg: num(week.avgHours) })}
          {week.wakeSpreadMin !== null ? ` ${t("spread", { minutes: week.wakeSpreadMin })}` : ""}
        </p>
      ) : null}

      <p className="text-meta text-fg-dim">{tonight ? t("guide") : t("empty")}</p>
      <p className="text-meta text-fg-faint">{t("tip")}</p>

      {error ? (
        <p role="alert" className="text-copy text-fg border border-line-strong rounded-tile px-3 py-2">
          {t("saveError")}
        </p>
      ) : null}
    </section>
  );
}
