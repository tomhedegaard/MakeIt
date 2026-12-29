/**
 * One set is planned on reps, on time or on distance. Every surface that
 * prints a set (pas, preview, program page) goes through here, so an
 * interval never shows up as "0 reps".
 */
export type SetTarget = {
  reps?: number | null;
  /** null = the member picks a weight, 0 = no load. */
  weight?: number | null;
  rpe?: number | null;
  seconds?: number | null;
  distanceM?: number | null;
};

export type SetKind = "reps" | "time" | "distance";

export function setKind(s: Pick<SetTarget, "seconds" | "distanceM">): SetKind {
  if (s.seconds && s.seconds > 0) return "time";
  if (s.distanceM && s.distanceM > 0) return "distance";
  return "reps";
}

export type SetUnits = { reps: string; kg: string; sec: string; min: string; m: string };

/** 30 → "30 sek.", 240 → "4 min", 90 → "1:30 min". */
export function formatSeconds(total: number, units: Pick<SetUnits, "sec" | "min">): string {
  if (total < 60) return `${total} ${units.sec}`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}${s ? `:${String(s).padStart(2, "0")}` : ""} ${units.min}`;
}

/** What to do in the set, without the load: "8 reps", "4 min", "30 m". */
export function formatWork(s: SetTarget, units: SetUnits): string {
  const kind = setKind(s);
  if (kind === "time") return formatSeconds(s.seconds as number, units);
  if (kind === "distance") return `${s.distanceM} ${units.m}`;
  return s.reps && s.reps > 0 ? `${s.reps} ${units.reps}` : "";
}

/** Full target: "5 reps · 100 kg · RPE 8". `choose` is shown when the member picks the weight. */
export function formatSetTarget(
  s: SetTarget,
  units: SetUnits,
  opts: { choose?: string; num?: (n: number) => string } = {},
): string {
  const num = opts.num ?? String;
  const parts = [formatWork(s, units)];
  if (s.weight == null) parts.push(opts.choose ?? "");
  else if (s.weight > 0) parts.push(`${num(s.weight)} ${units.kg}`);
  if (s.rpe) parts.push(`RPE ${num(s.rpe)}`);
  return parts.filter(Boolean).join(" · ") || "-";
}
