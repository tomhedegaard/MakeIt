import type { GaugeModel } from "@/lib/hrv/band";

/**
 * Måleren (DESIGN.md): a 270° arc that opens downwards, in ms. One tick per
 * step, the band as a heart-coloured arc, the average as a short cross
 * tick and this morning as a dot with a faint ring. Decoration for screen
 * readers: the reading is always written out in words below it.
 */
const SIZE = 264;
const C = SIZE / 2;
const R = 122;

export default function HrvGauge({ model, className }: { model: GaugeModel; className?: string }) {
  const span = model.maxMs - model.minMs;
  const angle = (ms: number) => ((135 + ((ms - model.minMs) / span) * 270) * Math.PI) / 180;
  const at = (ms: number, radius = R) =>
    [C + radius * Math.cos(angle(ms)), C + radius * Math.sin(angle(ms))].map((n) => n.toFixed(2));
  const arc = (from: number, to: number) => {
    const [x0, y0] = at(from);
    const [x1, y1] = at(to);
    const large = ((to - from) / span) * 270 > 180 ? 1 : 0;
    return `M${x0} ${y0}A${R} ${R} 0 ${large} 1 ${x1} ${y1}`;
  };
  const [markX, markY] = at(model.markMs);

  return (
    <svg
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      fill="none"
      stroke="var(--fg)"
      strokeWidth={1.25}
      strokeLinecap="round"
      aria-hidden
      data-hrv-gauge=""
      className={className}
    >
      <path d={arc(model.minMs, model.maxMs)} opacity={0.28} />
      {model.ticks.map((tick) => {
        const [x0, y0] = at(tick.ms, R - (tick.major ? 9 : 5));
        const [x1, y1] = at(tick.ms);
        return <path key={tick.ms} d={`M${x0} ${y0}L${x1} ${y1}`} opacity={tick.major ? 0.8 : 0.35} />;
      })}
      {model.band ? (
        <path data-gauge-band="" d={arc(model.band.lowMs, model.band.highMs)} stroke="var(--heart)" strokeWidth={7} opacity={0.55} />
      ) : null}
      {model.avgMs != null ? (
        <path
          data-gauge-avg=""
          d={`M${at(model.avgMs, R - 13).join(" ")}L${at(model.avgMs, R + 6).join(" ")}`}
          stroke="var(--heart)"
          strokeWidth={2}
        />
      ) : null}
      <circle cx={markX} cy={markY} r={13} fill="var(--heart)" stroke="none" opacity={0.22} />
      <circle data-gauge-mark="" cx={markX} cy={markY} r={6.5} fill="var(--heart)" stroke="var(--bg)" strokeWidth={2} />
    </svg>
  );
}
