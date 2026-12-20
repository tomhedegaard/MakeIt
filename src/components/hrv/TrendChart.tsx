import { useLocale, useTranslations } from "next-intl";
import ChartEmptyFrame from "@/components/ui/ChartEmptyFrame";
import { CHART_CRAFT } from "@/lib/svg/chart-craft";
import {
  buildTrendChartModel,
  type ChartReading,
} from "@/lib/hrv/trend-chart";

/**
 * SVG-native trend chart of a member's HRV history (V1.x §Task 3).
 *
 * Pure server-renderable presentational component — no state, no effects,
 * no client island. All geometry comes from `buildTrendChartModel`; this
 * component is a thin renderer that only emits SVG elements from the model.
 *
 * Strength-editorial with domain ink: axes, grid and labels stay monochrome
 * (`currentColor` + opacity), while the data itself — baseline band,
 * mean line and daily points — renders in the heart domain color
 * resolved from the /hrv data-domain scope (falls back to currentColor
 * outside it). See docs/DOMAIN_COLOR_SYSTEM.md.
 *
 * Z-order, back to front: grid → baseline band → mean area (fading) →
 * 7-day mean line → daily points → ring on the latest night. No frame. Axis labels are HTML. Sick days render as hollow
 * (outline-only) ticks.
 *
 * Empty series: a quiet charcoal frame — no invented data, no copy wall.
 *
 * Accessibility: an SVG `<title>`/`<desc>` plus a visually-hidden data-table
 * fallback give non-visual users the underlying readings.
 */

/** Fixed SVG coordinate space — the element scales to its container width. */
// Tall enough that the plot keeps ~170 px on a phone (640×240 gave ~90 px
// at 375, 640×360 ~141 px).
const VIEWPORT = { width: 640, height: 440 };

/** Format an ISO timestamp as a short localized date for the fallback table. */
function tableDate(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

/** lnRMSSD → whole-millisecond RMSSD. */
function rmssdMs(lnRmssd: number): string {
  return String(Math.round(Math.exp(lnRmssd)));
}

export default function TrendChart({
  readings,
}: {
  readings: ChartReading[];
}) {
  const t = useTranslations("Hrv.trendChart");
  const locale = useLocale();
  const model = buildTrendChartModel(readings, VIEWPORT);

  if (model.isEmpty) {
    return (
      <div className="text-fg" data-trend-chart="empty">
        <ChartEmptyFrame />
      </div>
    );
  }

  const { plot } = model;
  const last = model.points.at(-1);

  return (
    <div className="text-fg" data-trend-chart="ready">
      {/* Axis labels are HTML beside and under the SVG, so they stay 12 px
          at every width instead of scaling down with the viewBox. */}
      <div className="grid grid-cols-[auto_1fr] gap-x-2">
      <div className="relative text-micro text-fg-dim tabular whitespace-nowrap" aria-hidden>
        {/* Invisible widest label sizes the column. */}
        <span className="invisible block h-0 overflow-hidden">
          {model.yTicks.reduce((a, b) => (b.label.length > a.length ? b.label : a), "")}
        </span>
        {model.yTicks.map((tick, i) => (
          <span
            key={i}
            className="absolute right-0 -translate-y-1/2"
            style={{ top: `${(tick.y / VIEWPORT.height) * 100}%` }}
          >
            {tick.label}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${VIEWPORT.width} ${VIEWPORT.height}`}
        width="100%"
        // height is a CSS length attribute in SVG: "auto" is invalid and logs a
        // console error. The viewBox plus w-full/h-auto keeps the ratio.
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-labelledby="trendchart-title trendchart-desc"
        className="block w-full h-auto"
      >
        <title id="trendchart-title">{t("title")}</title>
        <desc id="trendchart-desc">
          {t("desc", { count: readings.length })}
        </desc>

        <defs>
          <linearGradient id="trendchart-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopOpacity={0.16} style={{ stopColor: "var(--chart-ink, var(--domain, currentColor))" }} />
            <stop offset="1" stopOpacity={0} style={{ stopColor: "var(--chart-ink, var(--domain, currentColor))" }} />
          </linearGradient>
        </defs>

        {/* Y-grid hairlines only: no frame, so the chart sits in the card
            instead of in a box (same language as the sleep chart). */}
        {model.yTicks.map((tick, i) => (
          <line
            key={`g${i}`}
            x1={plot.left}
            x2={plot.right}
            y1={tick.y}
            y2={tick.y}
            stroke={CHART_CRAFT.grid}
            strokeWidth={CHART_CRAFT.gridWidth}
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {/* Baseline band — tint language, not a solid wash. */}
        {model.baselineBand ? (
          <path
            d={model.baselineBand.path}
            fill="var(--domain, currentColor)"
            // Nord: 10 %. Glas og Grafit: båndet er 20 og 26 % (--band-opacity).
            style={{ fillOpacity: `var(--band-opacity, ${CHART_CRAFT.bandFillOpacity})` }}
            stroke="none"
          />
        ) : null}


        {/* Dashed personal average — the centre of the band. */}
        {model.personalAvg ? (
          <path
            d={model.personalAvg.path}
            fill="none"
            stroke="var(--domain, currentColor)"
            strokeWidth={CHART_CRAFT.avgStrokeWidth}
            strokeDasharray="5 4"
            strokeOpacity={0.55}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}

        {/* The mean's area fades out toward the baseline. */}
        {model.meanAreaPath ? <path d={model.meanAreaPath} fill="url(#trendchart-fade)" stroke="none" /> : null}

        {/* 7-day mean line — primary data ink. */}
        {model.meanLinePath ? (
          <path
            d={model.meanLinePath}
            fill="none"
            // Nord: domænefarve. Glas og Grafit: linjen er blæk (--chart-ink).
            stroke="var(--chart-ink, var(--domain, currentColor))"
            strokeWidth={CHART_CRAFT.meanStrokeWidth}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}

        {/* Daily points — editorial ticks, hollow outline for sick days. */}
        {model.points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            // The viewBox is 640 wide and scales down: 2.8 units is a ~2.5 px
            // dot at phone width (1.45 was ~0.7 px) and ~5 px on desktop.
            r={2.8}
            fill={p.isSick ? "none" : "var(--domain, currentColor)"}
            stroke="var(--domain, currentColor)"
            strokeWidth={p.isSick ? 1 : 0}
            vectorEffect="non-scaling-stroke"
          />
        ))}

        {/* A soft ring marks the latest night. */}
        {last ? (
          <circle
            cx={last.x}
            cy={last.y}
            r={11}
            fill="none"
            stroke="var(--domain, currentColor)"
            strokeOpacity={0.45}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      <div aria-hidden />
      <div className="relative h-5 text-micro text-fg-dim tabular" aria-hidden>
        {model.xTicks.map((tick, i) => (
          <span
            key={i}
            className={
              "absolute top-1 whitespace-nowrap " +
              (i === 0 && model.xTicks.length > 1
                ? ""
                : i === model.xTicks.length - 1 && model.xTicks.length > 1
                  ? "-translate-x-full"
                  : "-translate-x-1/2")
            }
            style={{ left: `${(tick.x / VIEWPORT.width) * 100}%` }}
          >
            {tick.label}
          </span>
        ))}
      </div>
      </div>

      {/* Legend: what the three marks are (spec §6.3 "graf med bånd"). */}
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-micro text-fg-dim" aria-hidden>
        <li className="inline-flex items-center gap-2">
          <span className="inline-block w-4 border-t-2 border-[color:var(--chart-ink,var(--domain,currentColor))]" />
          {t("legendMean")}
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="inline-block size-[3px] rounded-full bg-domain" />
          {t("legendNight")}
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="inline-block h-2.5 w-4 rounded-full bg-domain/20" />
          {t("legendBand")}
        </li>
      </ul>

      {/* Visually-hidden data-table fallback for non-visual users. */}
      <table className="sr-only">
        <caption>{t("caption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("colDate")}</th>
            <th scope="col">{t("colRmssd")}</th>
          </tr>
        </thead>
        <tbody>
          {readings.map((r, i) => (
            <tr key={i}>
              <td>{tableDate(r.measuredAt, locale)}</td>
              <td>{rmssdMs(r.lnRmssd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
