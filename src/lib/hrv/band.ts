/**
 * Personal HRV baseline band — view-model helpers for /hrv and /hrv/trends.
 *
 * Maturity follows the existing warm-up science (`baseline.ts`):
 *   0 readings        → empty
 *   1–13 readings     → building (first milestone is 7 nights)
 *   ≥14 readings      → steady (band uses a 14–28 day personal window)
 *
 * Qualitative labels collapse the 5-bucket readiness into Ro / Midt / Lav
 * for the member-facing hero. Readiness classification itself stays in
 * `classifyReadiness` — this module only shapes display.
 */
import { computeSwc, rollingMean, warmUpStateForCount } from "./baseline";
import type { ReadinessBucket } from "./types";
import type { ChartReading } from "./trend-chart";

export type BandMaturity = "empty" | "building" | "steady";
export type QualitativeBand = "ro" | "midt" | "lav";
export type EngineCue = "below" | "above";

/** First nights that build the personal band (cold-start copy). */
export const BUILDING_NIGHTS = 7;
/** Band is only drawn once this many valid nights exist. */
export const STEADY_NIGHTS = 14;
/** Upper bound of the personal-window used for the visual band. */
export const PERSONAL_WINDOW_MAX = 28;

export type HrvBandView = {
  state: BandMaturity;
  nightsCollected: number;
  nightsNeeded: number;
  latestMs: number | null;
  avgMs: number | null;
  bandLowMs: number | null;
  bandHighMs: number | null;
  qualitative: QualitativeBand | null;
  outOfBand: boolean;
  engineCue: EngineCue | null;
  readings: ChartReading[];
};

/**
 * Måleren (DESIGN.md): en skala i ms, som altid rummer morgenens måling,
 * snittet og båndet. Ingen score, kun de målte millisekunder.
 */
export type GaugeModel = {
  minMs: number;
  maxMs: number;
  /** One tick per `stepMs`; `major` ticks are drawn longer. */
  ticks: { ms: number; major: boolean }[];
  band: { lowMs: number; highMs: number } | null;
  avgMs: number | null;
  markMs: number;
};


/**
 * Collapse a 5-bucket readiness into the three-word Heart label.
 * High HRV = recovered (Ro); in-band = Midt; low HRV = Lav.
 */
export function qualitativeFromBucket(
  bucket: ReadinessBucket | null,
): QualitativeBand | null {
  if (!bucket) return null;
  if (bucket === "high" || bucket === "very_high") return "ro";
  if (bucket === "normal") return "midt";
  return "lav";
}

/** The three steps of the readiness meter (brand mark as data): lav 1, midt 2, ro 3. */
export function readyLevel(band: QualitativeBand): 1 | 2 | 3 {
  return band === "ro" ? 3 : band === "midt" ? 2 : 1;
}

export function isOutOfBand(bucket: ReadinessBucket | null): boolean {
  return bucket != null && bucket !== "normal";
}

export function bandMaturityForCount(count: number): BandMaturity {
  if (count <= 0) return "empty";
  if (count < STEADY_NIGHTS) return "building";
  return "steady";
}

/** lnRMSSD → whole-millisecond RMSSD. */
export function rmssdMsFromLn(lnRmssd: number): number {
  return Math.round(Math.exp(lnRmssd));
}

/**
 * Personal-window stats from the most recent 14–28 readings.
 * Returns null until the series is long enough for a steady band.
 */
export function personalWindowStats(
  readings: ChartReading[],
): { meanLn: number; swc: number; windowDays: number } | null {
  if (readings.length < STEADY_NIGHTS) return null;
  const window = readings.slice(-PERSONAL_WINDOW_MAX);
  const series = window.map((r) => r.lnRmssd);
  return {
    meanLn: rollingMean(series, series.length),
    swc: computeSwc(series),
    windowDays: window.length,
  };
}

/**
 * Build the member-facing band view from a chronological reading series.
 * Deterministic — no clock, no I/O.
 */
export function buildHrvBandView(readings: ChartReading[]): HrvBandView {
  const count = readings.length;
  const state = bandMaturityForCount(count);
  const latest = count > 0 ? readings[count - 1] : null;
  const latestMs = latest ? rmssdMsFromLn(latest.lnRmssd) : null;
  const stats = personalWindowStats(readings);
  const avgMs = stats ? rmssdMsFromLn(stats.meanLn) : null;
  const bandLowMs = stats ? rmssdMsFromLn(stats.meanLn - stats.swc) : null;
  const bandHighMs = stats ? rmssdMsFromLn(stats.meanLn + stats.swc) : null;

  const bucket = latest?.readinessBucket ?? null;
  const qualitative =
    state === "steady" ? qualitativeFromBucket(bucket) : null;
  const outOfBand = state === "steady" && isOutOfBand(bucket);

  let engineCue: EngineCue | null = null;
  if (outOfBand && (bucket === "low" || bucket === "very_low")) {
    engineCue = "below";
  } else if (outOfBand && (bucket === "high" || bucket === "very_high")) {
    engineCue = "above";
  }

  return {
    state,
    nightsCollected: count,
    nightsNeeded: state === "building" ? BUILDING_NIGHTS : STEADY_NIGHTS,
    latestMs,
    avgMs,
    bandLowMs,
    bandHighMs,
    qualitative,
    outOfBand,
    engineCue,
    readings,
  };
}

/**
 * Scale for the gauge. Null until there is a reading. The band and the
 * average join the scale only once the band is steady.
 */
export function buildGaugeModel(view: HrvBandView): GaugeModel | null {
  if (view.latestMs == null) return null;
  const steady = view.state === "steady";
  const band =
    steady && view.bandLowMs != null && view.bandHighMs != null
      ? { lowMs: view.bandLowMs, highMs: view.bandHighMs }
      : null;
  const avgMs = steady ? view.avgMs : null;

  const values = [view.latestMs];
  if (avgMs != null) values.push(avgMs);
  if (band) values.push(band.lowMs, band.highMs);
  let minMs = Math.min(...values);
  let maxMs = Math.max(...values);
  // Air at both ends, and never a scale narrower than 20 ms.
  const pad = Math.max(3, Math.round((maxMs - minMs) * 0.15));
  minMs -= pad;
  maxMs += pad;
  const short = 20 - (maxMs - minMs);
  if (short > 0) {
    minMs -= Math.floor(short / 2);
    maxMs += Math.ceil(short / 2);
  }
  minMs = Math.max(0, Math.round(minMs));
  maxMs = Math.round(maxMs);

  const span = maxMs - minMs;
  const stepMs = span <= 45 ? 1 : span <= 90 ? 2 : 5;
  const ticks: GaugeModel["ticks"] = [];
  for (let ms = Math.ceil(minMs / stepMs) * stepMs; ms <= maxMs; ms += stepMs) {
    ticks.push({ ms, major: ms % (stepMs * 5) === 0 });
  }
  return { minMs, maxMs, ticks, band, avgMs, markMs: view.latestMs };
}

/** Warm-up state for the same count — re-export so pages share one import. */
export { warmUpStateForCount };
