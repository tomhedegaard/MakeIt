import { glasViewport } from "@/lib/design/glas-viewport";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { getPublishedScienceItems } from "@/lib/data/science";
import PageTitle from "@/components/ui/PageTitle";
import ScienceFeed from "./ScienceFeed";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const generateViewport = glasViewport;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Science");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: { types: { "application/rss+xml": "/science/feed.xml" } },
  };
}

export default async function SciencePage() {
  const t = await getTranslations("Science");
  const items = await getPublishedScienceItems();

  return (
    <div className="mx-auto max-w-[860px] px-5 pt-12 lg:pt-16">
      <div>
        <PageTitle kicker={t("eyebrow")} title={t("title")} />
        <p className="mt-3 max-w-[60ch] text-fg-dim">
          {t("subtitle")}{" "}
          <a href="/science/feed.xml" className="border-b border-fg-dim text-fg hover:border-fg">
            {t("rss")}
          </a>
        </p>
      </div>

      <ScienceFeed items={items} />

      <footer className="mt-12 border-t hairline pt-5 text-meta text-fg-dim">
        {t("disclaimer")}
      </footer>
    </div>
  );
}
