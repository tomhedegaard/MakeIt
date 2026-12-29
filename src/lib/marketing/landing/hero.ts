/**
 * The lifter under the exercise wall: one back-squat rep in graphite,
 * rendered as alpha WebP by `tools/exercise-3d/lifters.py` into
 * `public/landing/hero/`. The poster is the first frame, standing.
 * `hero.test.ts` fails if any frame or the poster is missing.
 */
export const HERO_SEQUENCE = {
  base: "/landing/hero/squat",
  frameCount: 79,
  poster: { src: "/landing/hero/squat-poster.webp", width: 447, height: 719 },
} as const;

/**
 * The lifters beside the squat in the training chapter on wide screens.
 * Same script and same camera, every second frame of one rep, cropped to
 * the figure with the same air under the feet. `k` is the frame's height
 * relative to the squat's, so the bodies are drawn the same size. The
 * script prints all the numbers.
 */
export const SIDE_LIFTERS = [
  { key: "pushPress", base: "/landing/hero/push-press", frameCount: 30, k: 1.26, poster: { src: "/landing/hero/push-press-poster.webp", width: 489, height: 906 } },
  { key: "rdl", base: "/landing/hero/rdl", frameCount: 42, k: 0.984, poster: { src: "/landing/hero/rdl-poster.webp", width: 485, height: 707 } },
] as const;
