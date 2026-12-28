/**
 * Sleep without a wearable (report change 7): the member logs bedtime and
 * wake-up time, and we show length and how steady the wake-up time is.
 * Pure, no IO.
 */

export type SleepNight = { hours: number; wake?: string };

export type SleepSummary = {
  nights: number;
  avgHours: number;
  /** Minutes between earliest and latest wake-up; null under 3 timed nights. */
  wakeSpreadMin: number | null;
};

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Hours from bedtime to wake-up, across midnight when wake is earlier. */
export function hoursBetween(bed: string, wake: string): number {
  const diff = (minutes(wake) - minutes(bed) + 1440) % 1440;
  return Math.round((diff / 60) * 10) / 10;
}

export function sleepSummary(nights: SleepNight[]): SleepSummary | null {
  if (nights.length === 0) return null;
  const avgHours = Math.round((nights.reduce((sum, n) => sum + n.hours, 0) / nights.length) * 10) / 10;
  // ponytail: plain clock minutes, so wake-ups on both sides of midnight (night
  // shifts) read as a wide spread. Use circular statistics if that matters.
  const wakes = nights.flatMap((n) => (n.wake ? [minutes(n.wake)] : []));
  return {
    nights: nights.length,
    avgHours,
    wakeSpreadMin: wakes.length >= 3 ? Math.max(...wakes) - Math.min(...wakes) : null,
  };
}
