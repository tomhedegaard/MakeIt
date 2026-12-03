import type { Metadata, Viewport } from "next";
import { ArrowRight } from "lucide-react";
import Card from "@/components/ui/Card";
import SectionHeader from "@/components/ui/SectionHeader";
import ThemeScope from "@/components/ui/ThemeScope";
import { ICON } from "@/components/ui/icon";

// Prøveside for fundamentet i Glas og Grafit (DESIGN.md). Ingen data og
// ingen funktion: den viser systemets byggeklodser i begge tilstande og
// bruges til at måle slør og figur i de native skaller. ?mode=grafit
// tvinger den mørke tilstand; ellers følger siden telefonen.
export const metadata: Metadata = { title: "Glas og Grafit" };

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#CDCED3" },
    { media: "(prefers-color-scheme: dark)", color: "#000101" },
  ],
};

const NUMBERS = [
  { label: "Top", value: "137,5", unit: "kg" },
  { label: "Sæt", value: "16", unit: "" },
  { label: "Tid", value: "65", unit: "min" },
];

const TILES = [
  { domain: "heart", label: "HRV", value: "43", unit: "ms", note: "Under bånd" },
  { domain: "mind", label: "Søvn", value: "6,5", unit: "t", note: "Kort nat" },
  { domain: "food", label: "Protein", value: "142", unit: "g", note: "På vej" },
] as const;

export default async function GlasPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;

  return (
    <ThemeScope theme={mode === "grafit" ? "grafit" : "glas"} className="relative min-h-dvh overflow-x-clip">
      <div aria-hidden className="figure left-1/2 top-10 w-110 -translate-x-1/2" />

      <main className="mx-auto max-w-md px-5 pb-16 pt-24 safe-top">
        <p className="eyebrow">Fundament · prøveside</p>
        <h1 className="font-display text-title mt-2">Glas og Grafit.</h1>
        <p className="mt-3 max-w-xs text-copy text-fg-dim">
          Samme skrift, former og indhold. Kun lyset skifter.
        </p>

        <section className="glass -mx-1.5 mt-40 px-5 pb-4 pt-2" data-domain="body">
          <p className="flex min-h-11 items-center gap-2.5 border-b text-meta">
            <b className="chip whitespace-nowrap px-2 py-1 font-semibold">{"// HQ"}</b>
            Du sov kort. Vi holder topsættet og skærer ét sæt.
          </p>
          <SectionHeader className="mb-0 mt-3" eyebrow="Dagens session · STR-12 · uge 4" title="Dag A · Squat" />
          <dl className="mt-3 grid grid-cols-3 divide-x">
            {NUMBERS.map((n, i) => (
              <div key={n.label} className={i ? "pl-3.5" : undefined}>
                <dt className="text-micro text-fg-dim">{n.label}</dt>
                <dd className="mt-0.5">
                  <span className="font-display text-section numeric lit">{n.value}</span>
                  {n.unit ? <span className="text-meta text-fg-dim"> {n.unit}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-3.5 flex gap-1.5">
            <button type="button" className="btn btn-primary flex-1">
              Start pas <ArrowRight {...ICON} size={18} />
            </button>
            <button type="button" className="btn btn-ghost">
              Behold original
            </button>
          </div>
        </section>

        <ul className="-mx-1.5 mt-3 grid grid-cols-3 gap-2">
          {TILES.map((t) => (
            <li key={t.label} data-domain={t.domain} className="glass glass-tile h-22 px-3 pt-3">
              <p className="eyebrow eyebrow-domain">{t.label}</p>
              <p className="mt-0.5">
                <span className="font-display text-section numeric lit">{t.value}</span>
                <span className="text-meta text-fg-dim"> {t.unit}</span>
              </p>
              <p className="text-micro text-fg-dim">{t.note}</p>
            </li>
          ))}
        </ul>

        <Card className="-mx-1.5 mt-3">
          <h2 className="font-display text-card">Kort uden slør.</h2>
          <p className="mt-1 text-copy text-fg-dim">
            Sådan står et kort i lange lister, og når telefonen beder om mindre gennemsigtighed.
          </p>
          <label className="mt-4 block text-meta text-fg-dim" htmlFor="glas-felt">
            Felt
          </label>
          <input id="glas-felt" className="field mt-1.5" placeholder="Skriv her" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn">
              Sekundær
            </button>
            <button type="button" className="btn btn-sm">
              Lille
            </button>
          </div>
        </Card>
      </main>
    </ThemeScope>
  );
}
