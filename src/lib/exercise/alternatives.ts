/**
 * "Skift øvelse": which exercises may stand in for another.
 *
 * 1. A fixed list per exercise, best first. It covers the lifts in
 *    Balanceret sundhed and is approved by the trainer.
 * 2. Otherwise the library tags: same movement pattern and at least one
 *    shared primary muscle.
 *
 * Fast, explosive lifts are never suggested by tag: the library files a
 * box jump under "squat" and a swing under "hinge", and neither is a
 * stand-in for a heavy lift. Without a fixed list they get no suggestions.
 */
export const CURATED_ALTERNATIVES: Record<string, readonly string[]> = {
  // Styrke A
  "kettlebell-swing": ["box-jump", "broad-jump", "jump-squats", "medicine-ball-throw"],
  "trap-bar-deadlift": ["deadlift", "dumbbell-deadlift", "kettlebell-sumo-deadlift", "rdl", "kettlebell-romanian-deadlift", "machine-hip-thrust"],
  "dumbbell-bench-press": ["bench", "machine-chest-press", "push-up", "cable-chest-press", "kettlebell-bench-press", "smith-machine-bench-press"],
  "machine-seated-cable-row": ["chest-supported-dumbbell-row", "machine-neutral-row", "cable-single-arm-neutral-grip-row", "kettlebell-single-arm-row", "inverted-row", "trx-row"],
  "dumbbell-goblet-split-squat": ["dumbbell-reverse-lunge", "dumbbell-step-up-low", "barbell-split-squat", "bodyweight-reverse-lunge", "kettlebell-walking-lunges", "dumbbell-bulgarian-split-squat"],
  "dumbbell-suitcase-carry": ["kettlebell-suitcase-carry", "dumbbell-farmer-carry", "kettlebell-farmers-carry", "trap-bar-carry"],
  // Styrke B
  "box-jump": ["broad-jump", "jump-squats", "tuck-jump", "kettlebell-swing"],
  "back-squat": ["dumbbell-goblet-squat", "machine-leg-press", "front-squat", "kettlebell-goblet-squat", "machine-hack-squat", "smith-machine-squat"],
  "dumbbell-seated-overhead-press": ["selectorized-overhead-press-machine", "standing-dumbbell-overhead-press", "kettlebell-seated-overhead-press", "landmine-press", "ohp", "cable-overhead-press"],
  "lat-pulldown": ["machine-pulldown", "machine-assisted-pull-up", "band-assisted-pull-up", "pull-up", "neutral-grip-lat-pulldown", "chin-ups"],
  "single-leg-dumbbell-romanian-deadlift": ["kickstand-dumbbell-romanian-deadlift", "single-legged-romanian-deadlifts", "single-leg-back-extension", "dumbbell-single-leg-hip-thrust", "single-leg-glute-bridge"],
  "single-leg-balance": ["single-leg-balance-reach", "step-down-to-balance", "heel-and-toe-walks"],
  // Kondition og mobilitet
  "rowing-machine-steady-state": ["treadmill-run", "elliptical", "assault-bike", "incline-treadmill-walk"],
  "rowing-intervals": ["cycling-intervals", "running-intervals", "ski-erg", "assault-bike", "elliptical"],
  "incline-treadmill-walk": ["elliptical", "rowing-machine-steady-state", "treadmill-run", "long-run"],
  "90-90-hip-switches": ["half-kneeling-hip-flexor-rock", "spiderman-stretch", "goblet-squat-prying-hold", "worlds-greatest-stretch"],
  "quadruped-thoracic-rotation": ["open-book-rotation", "worlds-greatest-stretch"],
};

/**
 * The fixed list, or, for a lift that only appears as a stand-in, the lifts
 * it stands in for. Without it a permanent swap could not be undone.
 */
export function curatedFor(slug: string): readonly string[] {
  return (
    CURATED_ALTERNATIVES[slug] ??
    Object.keys(CURATED_ALTERNATIVES).filter((k) => CURATED_ALTERNATIVES[k].includes(slug))
  );
}

const FAST_PATTERNS = new Set(["jump", "olympic"]);
const FAST_SLUG =
  /swing|jump|snatch(?!-grip)|clean|jerk|push-press|throw|slam|plyo|sprint|speed|(?:^|-)(?:hop|bound)s?(?:-|$)/;

export function isFast(ex: { slug: string; pattern: string | null }): boolean {
  return FAST_PATTERNS.has(ex.pattern ?? "") || FAST_SLUG.test(ex.slug);
}

/** How many to show at once, overall and within one kind of equipment. */
export const MAX_ALTERNATIVES = 6;

export type SwapCandidate = {
  slug: string;
  pattern: string | null;
  equipment: string | null;
  primaryMuscles: readonly string[];
};

/**
 * Candidates best first. The caller shows the first six, or the first six
 * with one kind of equipment, so at most six of each kind are returned.
 */
export function rankAlternatives<T extends SwapCandidate>(current: SwapCandidate, candidates: readonly T[]): T[] {
  const curated = curatedFor(current.slug).flatMap((slug) => candidates.find((c) => c.slug === slug) ?? []);
  if (CURATED_ALTERNATIVES[current.slug] || !current.pattern || isFast(current)) return curated;

  const wanted = new Set(current.primaryMuscles);
  // Shared share of both lifts' primary muscles, so a lift that hits
  // everything does not beat the close match.
  const overlap = (c: SwapCandidate) => {
    const shared = c.primaryMuscles.filter((m) => wanted.has(m)).length;
    return shared / (wanted.size + c.primaryMuscles.length - shared || 1);
  };
  const ranked = candidates
    .filter((c) => c.slug !== current.slug && !curated.includes(c) && c.pattern === current.pattern && !isFast(c) && overlap(c) > 0)
    .sort((a, b) => overlap(b) - overlap(a));

  // Two of each kind first, so the short list is not six barbell lifts
  // when the barbell is what the member is missing.
  const seen = new Map<string, number>();
  const lead: T[] = [];
  const rest: T[] = [];
  for (const c of ranked) {
    const n = seen.get(c.equipment ?? "") ?? 0;
    seen.set(c.equipment ?? "", n + 1);
    if (n < 2) lead.push(c);
    else if (n < MAX_ALTERNATIVES) rest.push(c);
  }
  return [...curated, ...lead, ...rest];
}

const NO_LOAD = new Set(["bodyweight", "cardio-machine", "band", "suspension"]);

/** The old weight never follows along: null = the member picks one, 0 = no load. */
export function weightAfterSwap(equipment: string | null): number | null {
  return NO_LOAD.has(equipment ?? "") ? 0 : null;
}
