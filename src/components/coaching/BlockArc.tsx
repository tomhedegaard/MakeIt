/**
 * The program block as an arc: one segment per week over a half circle,
 * finished weeks in ink, the current week with a dot, the rest faint.
 * Same drawing language as Måleren (HrvGauge). Decoration: the week is
 * always written out in the number it frames.
 */
const W = 240;
const H = 128;
const CX = W / 2;
const CY = 120;
const R = 108;
const GAP = 3; // degrees between segments

const point = (deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return `${(CX + R * Math.cos(rad)).toFixed(2)} ${(CY + R * Math.sin(rad)).toFixed(2)}`;
};

export default function BlockArc({ weeks, current, className }: { weeks: number; current: number; className?: string }) {
  const n = Math.max(1, weeks);
  const step = 180 / n;
  const now = Math.min(n, Math.max(1, current)) - 1;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      fill="none"
      stroke="var(--fg)"
      strokeWidth={6}
      strokeLinecap="round"
      aria-hidden
      data-block-arc=""
      className={className}
    >
      {Array.from({ length: n }, (_, i) => {
        const from = 180 + i * step + GAP / 2;
        const to = 180 + (i + 1) * step - GAP / 2;
        return <path key={i} d={`M${point(from)}A${R} ${R} 0 0 1 ${point(to)}`} opacity={i <= now ? 0.9 : 0.16} />;
      })}
      <circle r={5} fill="var(--bg)" strokeWidth={2} transform={`translate(${point(180 + (now + 0.5) * step).replace(" ", ",")})`} />
    </svg>
  );
}
