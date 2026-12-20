import Image from "next/image";
import { Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { ICON } from "@/components/ui/icon";
import { MUNK_PORTRAIT_SRC } from "@/lib/marketing/munk";

/** A voice note drawn as bars; heights in percent of the row. */
const WAVE = [30, 55, 80, 45, 95, 60, 35, 70, 100, 50, 75, 40, 85, 55, 30, 65, 90, 45, 60, 35];

/**
 * The thread with Munk (`/messages` in the app), shown at page size.
 * It only shows what the app does: the member writes, sends a picture
 * or records a voice note; the coach can also answer with a recorded
 * video. No live calls and no co-coach threads, so neither is drawn.
 */
export default function MunkThread() {
  const t = useTranslations("Marketing.landing.munk.thread");
  const facts = t.raw("facts") as string[];

  return (
    <div className="mt-[clamp(56px,7vw,112px)] grid items-center gap-[clamp(40px,6vw,96px)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <ol
        aria-label={t("aria")}
        className="flex list-none flex-col gap-2.5 rounded-card border border-line bg-bg-2 p-[clamp(18px,3vw,36px)] text-[clamp(15px,1.2vw,17px)]"
      >
        <li className="max-w-[80%] self-end rounded-tile bg-fg px-4 py-3 text-bg">{t("me1")}</li>
        <li className="flex w-[min(80%,320px)] items-center gap-3 self-end rounded-tile bg-fg px-4 py-3 text-bg">
          <span aria-hidden="true" className="flex h-7 flex-1 items-center gap-[3px]">
            {WAVE.map((h, i) => (
              <i key={i} style={{ height: `${h}%` }} className="flex-1 rounded-full bg-bg opacity-80" />
            ))}
          </span>
          <span className="whitespace-nowrap text-micro">{t("voice")}</span>
        </li>
        <li className="mt-3 w-[min(80%,300px)] self-start overflow-hidden rounded-tile border border-line bg-bg">
          <span className="relative block aspect-[4/3]">
            {MUNK_PORTRAIT_SRC !== null ? (
              <Image
                src={MUNK_PORTRAIT_SRC}
                alt=""
                fill
                sizes="300px"
                className="object-cover object-[50%_22%]"
              />
            ) : null}
            <span aria-hidden="true" className="absolute inset-0 grid place-items-center">
              <i className="grid size-12 place-items-center rounded-full bg-fg text-bg">
                <Play {...ICON} className="size-4" />
              </i>
            </span>
          </span>
          <span className="block px-4 py-2.5 text-micro text-fg-dim">{t("video")}</span>
        </li>
        <li className="max-w-[80%] self-start rounded-tile border border-line bg-bg px-4 py-3">{t("m1")}</li>
      </ol>

      <div>
        <h3 className="font-display text-[clamp(34px,3.6vw,54px)]">{t("heading")}</h3>
        <p className="mt-[18px] max-w-[42ch] text-[clamp(17px,1.35vw,20px)] text-fg-dim">{t("sub")}</p>
        <ul className="mt-[26px] grid list-none p-0">
          {facts.map((fact) => (
            <li key={fact} className="border-t border-line py-3.5 font-medium last:border-b">
              {fact}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
