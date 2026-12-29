/**
 * The hero's lifter: one back-squat rep from the MoveKit demo
 * (the old white `back-squat-portrait.mp4`, frames 0 to 116; in git at
 * d2428bd, before the graphite renders replaced it),
 * keyed off its white backdrop and saved as alpha WebP in
 * `public/landing/hero/`. The poster is the first frame, standing.
 * `hero.test.ts` fails if any frame or the poster is missing.
 */
export const HERO_SEQUENCE = {
  base: "/landing/hero/squat",
  frameCount: 117,
  poster: { src: "/landing/hero/squat-poster.webp", width: 406, height: 720 },
} as const;

/**
 * The lifters beside the squat in the training chapter on wide screens.
 * Same recipe from `push-press-portrait.mp4` and `rdl-portrait.mp4`
 * (ffmpeg `colorkey=0xF4F5F0:0.10:0.06`), every second frame of one rep,
 * cropped to the figure with the squat's share of air under the feet.
 * `k` is the frame's height relative to the squat's when the bodies are
 * drawn the same size.
 */
export const SIDE_LIFTERS = [
  { key: "pushPress", base: "/landing/hero/push-press", frameCount: 32, k: 1.157, poster: { src: "/landing/hero/push-press-poster.webp", width: 246, height: 647 } },
  { key: "rdl", base: "/landing/hero/rdl", frameCount: 61, k: 0.946, poster: { src: "/landing/hero/rdl-poster.webp", width: 370, height: 433 } },
] as const;
