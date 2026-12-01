import Link from "next/link";
import { getTranslations } from "next-intl/server";
import Container from "@/components/Container";
import PageTitle from "@/components/ui/PageTitle";
import { getMyBuddy } from "@/lib/data/buddy";
import { glasViewport } from "@/lib/design/glas-viewport";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const generateViewport = glasViewport;

/**
 * CC-3 — /buddy/why explainer surface.
 *
 * Spec: docs/superpowers/specs/2026-05-25-crew-coaching-pyramid-v0-design.md §5, §6
 *
 * Renders the matcher's top_factors (CC-2 pairing_reason jsonb) as
 * localized one-line explanations. Each factor code maps to a Coach-
 * Pyramid-style sentence in Coach.Buddy.factors.* so the algorithmic
 * decision becomes legible: "you and Mads paired because..."
 *
 * If the member has no buddy yet, link back to /buddy (which shows
 * the empty state honestly).
 */
const KNOWN_FACTORS: ReadonlySet<string> = new Set([
  "engagement_balance",
  "training_phase_offset",
  "goal_focus_alignment",
  "hrv_pattern_complement",
  "session_frequency_match",
]);

export default async function BuddyWhyPage() {
  const t = await getTranslations("Buddy");
  const buddy = await getMyBuddy();

  if (!buddy || !buddy.pairingReason) {
    return (
      <Container className="py-6 lg:py-12 space-y-6">
        <div className="pt-2">
          <PageTitle size="compact" kicker={t("eyebrow")} title={t("whyTitleEmpty")} />
          <p className="mt-2 text-fg-dim text-copy">
            {t("whyEmptyBody")}
          </p>
        </div>
        <Link href="/buddy" className="btn">
          {t("backToBuddy")}
        </Link>
      </Container>
    );
  }

  // Render only factors the matcher knows — defensive against future
  // codes appearing in older rows (or vice versa) without breaking i18n.
  const factors = buddy.pairingReason.top_factors.filter((f) =>
    KNOWN_FACTORS.has(f),
  );

  return (
    <Container className="py-6 lg:py-12 space-y-6">
      <div className="pt-2">
        <PageTitle
          size="compact"
          kicker={t("eyebrow")}
          title={t("whyTitle", { handle: buddy.buddyHandle })}
        />
        <p className="mt-2 text-fg-dim text-copy">{t("whyIntro")}</p>
      </div>

      <ol className="space-y-3 list-none">
        {factors.map((code, i) => (
          <li
            key={code}
            className="surface rounded-tile p-4 flex items-start gap-3"
          >
            <span className="numeric text-section text-fg-faint shrink-0">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div>
              <div className="eyebrow mb-1">{t(`factors.${code}.title`)}</div>
              <p className="text-copy text-fg/90">
                {t(`factors.${code}.body`, { handle: buddy.buddyHandle })}
              </p>
            </div>
          </li>
        ))}
      </ol>

      <footer className="pt-4 border-t hairline">
        <p className="text-meta text-fg-faint">
          {t("whyAlgoLine", {
            version: buddy.pairingReason.algo_version,
            score: buddy.pairingReason.score,
          })}
        </p>
        <Link
          href="/buddy"
          className="btn btn-sm mt-4 inline-flex"
        >
          {t("backToBuddy")}
        </Link>
      </footer>
    </Container>
  );
}
