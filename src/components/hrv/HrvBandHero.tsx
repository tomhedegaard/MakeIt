import ChartEmptyFrame from "@/components/ui/ChartEmptyFrame";
import HrvGauge from "@/components/hrv/HrvGauge";
import { ReadyMark } from "@/components/brand/MakeItMark";
import { readyLevel } from "@/lib/hrv/band";
import {
  buildGaugeModel,
  type HrvBandView,
  type QualitativeBand,
} from "@/lib/hrv/band";

export type HrvBandCopy = {
  latest: string;
  unit: string;
  avg: string;
  qualitative: Record<QualitativeBand, string>;
  emptyTitle: string;
  emptyBody: string;
  buildingTitle: string;
  buildingBody: string;
  buildingNights: string;
  steadyEyebrow: string;
  engineBelow: string;
  engineAbove: string;
  disclaimer: string;
  legendBand: string;
  legendAvg: string;
  rangeLabel: string;
  /** "under dit bånd": said after "Lav" when the night fell below the band. */
  belowBand: string;
};

/**
 * Daily Heart hero (DESIGN.md, Måleren): the gauge over the figure's chest,
 * this morning's HRV in a glass disc, and under it the reading in words:
 * Ro/Midt/Lav, the personal band and the average. The words carry the
 * content; the gauge is decoration for screen readers.
 */
export default function HrvBandHero({
  view,
  copy,
  showEngineCue = true,
}: {
  view: HrvBandView;
  copy: HrvBandCopy;
  /** Off when HQ's note sits in its own fortællebånd below the hero. */
  showEngineCue?: boolean;
}) {
  const gauge = buildGaugeModel(view);
  const hasRange = view.bandLowMs != null && view.bandHighMs != null;
  // "Dit normalområde 54–68 ms": the band in numbers, seen and spoken.
  const rangeText = hasRange
    ? `${view.bandLowMs}–${view.bandHighMs} ${copy.unit}`
    : null;
  const rangeAria = [
    rangeText ? `${copy.rangeLabel}: ${rangeText}` : copy.rangeLabel,
    view.latestMs != null ? `${copy.latest}: ${view.latestMs} ${copy.unit}` : null,
    view.qualitative ? copy.qualitative[view.qualitative] : null,
  ]
    .filter(Boolean)
    .join(". ");

  if (view.state === "empty" || !gauge) {
    return (
      <section data-hrv-band={view.state} data-domain="heart" className="surface-2 overflow-hidden max-md:-mx-1.5">
        <div className="px-6 py-8 md:px-8 md:py-10">
          <h2 className="font-display text-section mb-3">
            {copy.emptyTitle}
          </h2>
          <p className="text-fg-dim text-copy max-w-md">
            {copy.emptyBody}
          </p>
          <div className="mt-6" aria-hidden>
            <ChartEmptyFrame />
          </div>
        </div>
        <div className="px-6 py-3 md:px-8 border-t hairline">
          <p className="text-meta text-fg-dim">{copy.disclaimer}</p>
        </div>
      </section>
    );
  }

  return (
    <section data-hrv-band={view.state} data-domain="heart" className="relative isolate text-center">
      {/* Figuren som nærbillede: måleren ligger over brystet. Pynt, tonet
          ud i top og bund. Desktop er ikke tegnet, så dér vises den ikke. */}
      <div aria-hidden className="figure-crop absolute -inset-x-5 -top-2 -z-10 h-69 lg:hidden">
        <div className="figure -top-108 left-1/2 w-190 -translate-x-[47%]" />
      </div>

      <div className="relative mx-auto size-66" role="img" aria-label={rangeAria}>
        <HrvGauge model={gauge} className="absolute inset-0 size-full overflow-visible" />
        <div className="glass absolute inset-12.5 grid place-content-center rounded-full">
          <span className="text-meta text-fg-dim">{copy.latest}</span>
          <span>
            <span className="font-display text-hero numeric lit">{view.latestMs}</span>
            <span className="ml-1 text-card text-fg-dim">{copy.unit}</span>
          </span>
        </div>
      </div>

      <div className="mt-3">
        {view.qualitative ? (
          <p data-qualitative={view.qualitative} className="chip inline-flex h-9 items-center gap-2 pl-3 pr-3.5 text-copy font-medium">
            {/* The MakeIt A as the readiness meter (docs/BRAND_MARK.md). */}
            <ReadyMark level={readyLevel(view.qualitative)} label="" className="h-3.5 text-domain" />
            <span>{copy.qualitative[view.qualitative]}</span>
            {view.engineCue === "below" ? <span className="font-normal text-fg-dim">· {copy.belowBand}</span> : null}
          </p>
        ) : (
          <p className="chip inline-flex h-9 items-center px-3.5 text-meta text-fg-dim">{copy.buildingNights}</p>
        )}

        {view.state === "building" ? (
          <p className="mx-auto mt-3 max-w-md text-copy text-fg-dim">{copy.buildingBody}</p>
        ) : (
          <p className="mt-2 text-meta text-fg-dim">
            <span data-hrv-normal-range>
              {copy.steadyEyebrow}
              {rangeText ? (
                <>
                  {" "}
                  <span className="numeric font-medium text-fg">{rangeText}</span>
                </>
              ) : null}
            </span>
            {view.avgMs != null ? (
              <>
                {" · "}
                {copy.legendAvg} <span className="numeric font-medium text-fg">{view.avgMs} {copy.unit}</span>
              </>
            ) : null}
          </p>
        )}

        {showEngineCue && view.engineCue ? (
          <p data-engine-cue={view.engineCue} className="mx-auto mt-4 max-w-lg text-copy text-fg-dim">
            {view.engineCue === "below" ? copy.engineBelow : copy.engineAbove}
          </p>
        ) : null}

        <p className="mt-3 text-meta text-fg-dim">{copy.disclaimer}</p>
      </div>
    </section>
  );
}
