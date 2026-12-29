"use client";

import { useRef, useState, useTransition } from "react";
import { ArrowLeftRight, Pause, Play } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ICON } from "@/components/ui/icon";
import { Sheet, SheetContent } from "@/components/ui/Sheet";
import type { SwapOption, SwapResult, SwapScope } from "@/lib/data/exercise-swap";
import { resolveDemoAssets } from "@/lib/data/demo-assets";
import { MAX_ALTERNATIVES } from "@/lib/exercise/alternatives";
import { intlLocaleTag } from "@/i18n/config";
import { cn, formatNumber } from "@/lib/utils";
import { listSwapOptionsAction, swapExerciseAction } from "./actions";

/**
 * "Skift øvelse": the machine is taken, the gym does not have it, or the
 * member would rather use dumbbells. One tap opens the list, one tap on
 * an exercise swaps it. We never ask why.
 */
export default function SwapExercise({
  sessionExerciseId,
  exerciseName,
  onSwapped,
}: {
  sessionExerciseId: string;
  exerciseName: string;
  onSwapped: (result: SwapResult, last: SwapOption["last"]) => void;
}) {
  const t = useTranslations("Session.swap");
  const tEquip = useTranslations("Train.equipment");
  const tag = intlLocaleTag(useLocale());
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<SwapOption[] | null>(null);
  const [failed, setFailed] = useState<"load" | "swap" | null>(null);
  const [scope, setScope] = useState<SwapScope>("today");
  const [equipment, setEquipment] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function openSheet() {
    setOpen(true);
    setFailed(null);
    setOptions(null);
    setEquipment(null);
    startTransition(async () => {
      const list = await listSwapOptionsAction(sessionExerciseId).catch(() => null);
      if (list) setOptions(list);
      else setFailed("load");
    });
  }

  function choose(option: SwapOption) {
    if (pending) return;
    setFailed(null);
    startTransition(async () => {
      const result = await swapExerciseAction({ sessionExerciseId, slug: option.slug, scope }).catch(() => null);
      if (!result) {
        setFailed("swap");
        return;
      }
      setOpen(false);
      onSwapped(result, option.last);
    });
  }

  const kinds = [...new Set((options ?? []).flatMap((o) => o.equipment ?? []))];
  const shown = (options ?? [])
    .filter((o) => !equipment || o.equipment === equipment)
    // The way back to the program's own exercise does not take a place.
    .filter((o, i, all) => o.original || i - (all[0]?.original ? 1 : 0) < MAX_ALTERNATIVES);

  return (
    <>
      <button type="button" className="btn btn-sm mt-3" onClick={openSheet}>
        <ArrowLeftRight {...ICON} size={16} aria-hidden />
        {t("open")}
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent title={t("title")} description={t("description", { lift: exerciseName })}>
          <div className="space-y-5 pb-4" aria-busy={pending}>
            <div role="group" aria-label={t("scopeLabel")} className="grid grid-cols-2 gap-2">
              {(["today", "program"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={scope === s}
                  data-active={scope === s}
                  className="pill touch-app h-11 justify-center"
                  onClick={() => setScope(s)}
                >
                  {t(`scope.${s}`)}
                </button>
              ))}
            </div>
            <p className="text-meta text-fg-dim">{t(`scopeHint.${scope}`)}</p>

            {kinds.length > 1 ? (
              <div role="group" aria-label={t("equipmentLabel")} className="pillgroup">
                {[null, ...kinds].map((kind) => (
                  <button
                    key={kind ?? "all"}
                    type="button"
                    aria-pressed={equipment === kind}
                    data-active={equipment === kind}
                    className="pill touch-app flex-none px-4"
                    onClick={() => setEquipment(kind)}
                  >
                    {kind ? equipmentLabel(tEquip, kind) : t("allEquipment")}
                  </button>
                ))}
              </div>
            ) : null}

            <div role="status" className="text-meta text-fg-dim empty:hidden">
              {failed ? t(`error.${failed}`) : !options ? t("loading") : options.length === 0 ? t("empty") : null}
            </div>

            <ul className="space-y-2">
              {shown.map((o) => (
                <li key={o.slug} className="surface-2 flex items-center gap-3 p-3">
                  {o.demoAssetUrl ? (
                    <Clip url={o.demoAssetUrl} label={t("clip", { lift: o.name })} />
                  ) : null}
                  <button
                    type="button"
                    aria-disabled={pending}
                    onClick={() => choose(o)}
                    className={cn("min-h-11 min-w-0 flex-1 text-left", pending && "opacity-60")}
                  >
                    <span className="block font-display text-card">{o.name}</span>
                    <span className="mt-1 block text-meta text-fg-dim">
                      {[
                        o.original ? t("original") : null,
                        o.equipment ? equipmentLabel(tEquip, o.equipment) : null,
                        o.last
                          ? t("last", { weight: formatNumber(o.last.weight, tag), reps: o.last.reps })
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function equipmentLabel(t: ReturnType<typeof useTranslations<"Train.equipment">>, kind: string): string {
  const key = kind as Parameters<typeof t.has>[0];
  return t.has(key) ? t(key) : kind;
}

/** Still until tapped: six loops at once is noise, and data on a gym's wifi. */
function Clip({ url, label }: { url: string; label: string }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const portrait = resolveDemoAssets(url, "portrait");
  const landscape = resolveDemoAssets(url);
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={playing}
      className="relative shrink-0 overflow-hidden rounded-tile border hairline bg-(--inset)"
      onClick={() => {
        const video = ref.current;
        if (!video) return;
        if (video.paused) void video.play().catch(() => {});
        else video.pause();
      }}
    >
      <video
        ref={ref}
        loop
        muted
        playsInline
        preload="none"
        poster={portrait.poster}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        className="block w-16 aspect-[3/4] object-cover"
      >
        <source src={portrait.webm} type="video/webm" />
        <source src={portrait.mp4} type="video/mp4" />
        <source src={landscape.webm} type="video/webm" />
        <source src={landscape.mp4} type="video/mp4" />
      </video>
      <span aria-hidden className="btn-on-media absolute bottom-1 right-1 grid size-6 place-items-center rounded-control">
        {playing ? <Pause {...ICON} size={12} /> : <Play {...ICON} size={12} />}
      </span>
    </button>
  );
}
