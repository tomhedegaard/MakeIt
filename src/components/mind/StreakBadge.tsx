/**
 * Streak display — current / longest. Tiny presentational component.
 * Labels come from Mind.check so DA/EN follow the member locale.
 */
export default function StreakBadge({
  current,
  longest,
  currentLabel,
  longestLabel,
}: {
  current: number;
  longest: number;
  currentLabel: string;
  longestLabel: string;
}) {
  return (
    <div className="inline-flex items-baseline gap-3 rounded-tile border hairline bg-(--soft-card) px-4 py-2">
      <span className="font-display text-section tabular-nums text-[color:var(--domain-text,var(--domain))] lit">{current}</span>
      <span className="text-fg-dim text-meta">{currentLabel}</span>
      {longest > current ? (
        <span className="text-fg-dim text-micro">
          · {longestLabel}
        </span>
      ) : null}
    </div>
  );
}
