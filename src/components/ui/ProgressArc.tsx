import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Progress as a half circle with the number inside it: a faint track, the
 * value in ink and a dot where it stands. Same drawing language as Måleren
 * (HrvGauge) and BlockArc. Carries the same progressbar semantics as
 * Progress, so the value is read, not just seen.
 */
const W = 240;
const H = 128;
const CX = W / 2;
const CY = 120;
const R = 108;

const point = (deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return `${(CX + R * Math.cos(rad)).toFixed(2)} ${(CY + R * Math.sin(rad)).toFixed(2)}`;
};

export default function ProgressArc({
  value,
  max = 100,
  label,
  valueText,
  className,
  children,
}: {
  value: number;
  max?: number;
  label: string;
  valueText?: string;
  className?: string;
  /** The number the arc frames; sits on its baseline. */
  children?: ReactNode;
}) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  const end = 180 + share * 180;
  return (
    <div
      // No max, no progress to read: the arc is an empty track and the
      // number inside it speaks for itself.
      {...(max > 0
        ? { role: "progressbar", "aria-label": label, "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": value, "aria-valuetext": valueText }
        : {})}
      className={cn("relative mx-auto w-60", className)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} fill="none" stroke="var(--fg)" strokeWidth={6} strokeLinecap="round" aria-hidden data-progress-arc="" className="block w-full">
        <path d={`M${point(180)}A${R} ${R} 0 0 1 ${point(360)}`} opacity={0.16} />
        {share > 0 ? <path d={`M${point(180)}A${R} ${R} 0 0 1 ${point(end)}`} opacity={0.9} /> : null}
        <circle r={5} fill="var(--bg)" strokeWidth={2} transform={`translate(${point(end).replace(" ", ",")})`} />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">{children}</div>
    </div>
  );
}
