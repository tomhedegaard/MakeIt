import Image from "next/image";
import { useTranslations } from "next-intl";
import DemoLoop from "@/components/marketing/DemoLoop";
import ExerciseTile from "./ExerciseTile";
import GalleryRig from "./GalleryRig";
import ScrollSequence from "./ScrollSequence";
import { HERO_SEQUENCE, SIDE_LIFTERS } from "@/lib/marketing/landing/hero";

/**
 * The wall: one moving demo, then stills from the real library. The lead
 * is only bigger in the static grid (a 2 × 2 cell); in the swipe row and
 * the pinned gallery every tile has the same size and the lead is simply
 * the one already playing (its dot is lit, like a tile under the mouse).
 */
const LEAD = "deadlift";
/** Real lifts from the MakeIt shoots (Drev, "DET HER ER MAKEIT"), 4:5. */
const PHOTOS = ["doedloeft", "roning", "haenger", "groen-strap", "blaa-strap"] as const;
const WALL = ["back-squat", "bench", "pull-up", "hip-thrust", "ohp", "row", "rdl", "front-squat"] as const;

/**
 * Krop: the exercise library as a wall of the real 3D demos on a grey
 * field with ink type. Training is black and grey on the landing (owner
 * decision 2026-10-05): the live session is already ink, and the body
 * orange sat too close to the heart red. Server component; only the lead loop is a client island (it
 * plays in view, never with reduced motion).
 *
 * Below 1024 px the wall is a row to swipe. On wide screens GalleryRig
 * turns it into a pinned gallery: the stage (heading and wall) holds
 * still while the visitor's scroll slides the tiles sideways
 * (globals.css `[data-gallery="on"]`). Without JS it is the grid it
 * always was.
 *
 * Under the wall the library's own lifter does one back-squat rep,
 * scrubbed by its trip through the viewport (it stood in the hero until
 * the figure took that place, DESIGN.md, Landing). The poster is the
 * resting state, so nothing waits for JS or moves with reduced motion.
 */
export default function ChapterTrain() {
  const t = useTranslations("Marketing.landing.chapters.train");
  const s = useTranslations("Marketing.landing.screens");
  const h = useTranslations("Marketing.landing.hero");
  const facts = t.raw("facts") as string[];

  return (
    <section id="train" aria-labelledby="train-heading" className="scroll-mt-[68px] overflow-x-clip bg-bg-2 text-fg">
      <div className="mx-auto max-w-[1360px] px-4 py-[clamp(72px,9vw,140px)] md:px-8">
        <div data-gallery="">
          <div data-gallery-stage>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
              <h2 id="train-heading" className="font-display max-w-[9em] text-[clamp(48px,7vw,112px)] leading-[0.9]!">
                {t("heading")}
              </h2>
              <p className="max-w-[44ch] text-[clamp(17px,1.35vw,20px)] text-fg-body">{t("sub")}</p>
            </div>

            <p className="mt-12 text-[13px] text-fg-dim lg:mt-16">
              <span className="pointer-coarse:hidden">{t("hint")}</span>
              <span className="hidden pointer-coarse:inline">{t("hintTouch")}</span>
            </p>
            <ul
              data-gallery-track
              className="-mx-4 mt-3 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:-mx-8 md:scroll-px-8 md:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-3 lg:overflow-visible lg:px-0"
            >
              <li
                className="flex w-[64vw] max-w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-tile bg-bg-3 text-fg lg:col-span-2 lg:row-span-2 lg:w-auto lg:max-w-none"
              >
                <DemoLoop
                  src={`/exercise-demos/${LEAD}.webm`}
                  label={t(`names.${LEAD}`)}
                  pauseLabel={s("pause")}
                  playLabel={s("play")}
                  className="aspect-[720/398] w-full"
                  compact
                />
                <p className="mt-auto flex items-center justify-between gap-2 px-3 pb-3 pt-1 text-[14px]">
                  {t(`names.${LEAD}`)}
                  <span aria-hidden="true" className="size-2 rounded-full bg-signal" />
                </p>
              </li>
              {WALL.map((slug) => (
                <li key={slug} className="w-[64vw] max-w-[300px] shrink-0 snap-start lg:w-auto lg:max-w-none">
                  <ExerciseTile slug={slug} name={t(`names.${slug}`)} playLabel={s("play")} />
                </li>
              ))}
            </ul>
          </div>
          <GalleryRig />
        </div>

        {/* The real thing next to the drawn demos: a row to swipe on a
            phone, five across on wide screens. No motion. */}
        <ul className="-mx-4 mt-12 flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:-mx-8 md:scroll-px-8 md:px-8 lg:mx-0 lg:mt-16 lg:grid lg:grid-cols-5 lg:gap-3 lg:overflow-visible lg:px-0">
          {PHOTOS.map((slug) => (
            <li key={slug} className="w-[64vw] max-w-[300px] shrink-0 snap-start lg:w-auto lg:max-w-none">
              <Image
                src={`/landing/fotos/${slug}.jpg`}
                alt={t(`photos.${slug}`)}
                width={1120}
                height={1400}
                sizes="(min-width: 1024px) 20vw, 64vw"
                className="aspect-[4/5] w-full rounded-tile object-cover"
              />
            </li>
          ))}
        </ul>

        <ul className="mt-12 grid gap-x-8 gap-y-5 md:grid-cols-3 lg:mt-16">
          {facts.map((fact) => (
            <li key={fact} className="border-t border-line-strong pt-4 text-[clamp(16px,1.3vw,19px)]">
              {fact}
            </li>
          ))}
        </ul>
        {/* One lifter on a phone, three side by side from 1024 px. They
            share the row, so one scroll moves all three. */}
        <div className="mt-10 flex items-end justify-center gap-[clamp(32px,6vw,96px)] [--lifter:clamp(260px,70vw,460px)] lg:[--lifter:clamp(340px,30vw,460px)]">
          <ScrollSequence
            fit="contain"
            base={HERO_SEQUENCE.base}
            frameCount={HERO_SEQUENCE.frameCount}
            poster={{ ...HERO_SEQUENCE.poster, alt: h("lifterAlt") }}
            className="h-(--lifter) w-auto"
            style={{ aspectRatio: `${HERO_SEQUENCE.poster.width} / ${HERO_SEQUENCE.poster.height}` }}
          />
          {SIDE_LIFTERS.map((seq) => (
            <ScrollSequence
              key={seq.key}
              fit="contain"
              base={seq.base}
              frameCount={seq.frameCount}
              poster={{ ...seq.poster, alt: t(`lifters.${seq.key}`) }}
              className="hidden w-auto lg:block"
              style={{ height: `calc(var(--lifter) * ${seq.k})`, aspectRatio: `${seq.poster.width} / ${seq.poster.height}` }}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
