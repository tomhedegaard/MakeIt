import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Container from "@/components/Container";
import PageTitle from "@/components/ui/PageTitle";
import { COMPANY } from "@/lib/company";
import {
  dominantView,
  getExerciseBySlug,
} from "@/lib/data/exercises";
import {
  FORM_CHECK_LIMIT,
  type FormCheckQuota,
} from "@/lib/data/form-check-quota";
import { getFormCheckQuota } from "@/lib/data/form-check-quota-server";
import { getSession } from "@/lib/auth";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import FormCheckTrigger from "@/components/exercise/FormCheckTrigger";
import ExerciseHero from "./ExerciseHero";
import { isYouthAccount } from "@/lib/youth/account";

type Params = Promise<{ slug: string }>;

// Rendered on demand. We can't pre-render via generateStaticParams
// because the Supabase server client reads cookies, which isn't
// allowed at build time. Per-page caching can be added later via
// an ISR `revalidate` export if traffic warrants it.

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const ex = await getExerciseBySlug(slug);
  const t = await getTranslations("Train.detail");
  return {
    title: ex ? `${ex.name} · Train · ${COMPANY.product}` : t("metaFallback"),
  };
}

export default async function ExerciseDetailPage({
  params,
}: {
  params: Params;
}) {
  const { slug } = await params;
  const ex = await getExerciseBySlug(slug);
  if (!ex) notFound();

  const t = await getTranslations("Train");

  const view = dominantView(ex);

  // Form-check quota for the current member — drives the upgrade CTA
  // when they've used their tier allowance. Demo-mode = Legend (unlimited).
  let quota: FormCheckQuota;
  let youth = false;
  if (SUPABASE_ENABLED) {
    const member = await getSession();
    // MakeIt Ung: no form-check trigger (spec afsnit 3).
    youth = member ? await isYouthAccount(member.id) : false;
    quota = member
      ? await getFormCheckQuota(member.id, member.tier)
      : {
          used: 0,
          limit: 0,
          remaining: 0,
          resetsAt: new Date().toISOString(),
          hasRemaining: false,
        };
  } else {
    quota = {
      used: 0,
      limit: FORM_CHECK_LIMIT.Legend,
      remaining: FORM_CHECK_LIMIT.Legend,
      resetsAt: new Date().toISOString(),
      hasRemaining: true,
    };
  }

  return (
    <>
      {/* Custom header — denser than PageHeader because the figure
          + cues hero is what the page is really about. */}
      <div className="border-b border-[color:var(--page-rule,var(--line))]">
        <Container className="py-8 md:py-12">
          <div className="flex items-start justify-between gap-6">
            <div className="min-w-0">
              <div className="eyebrow mb-3 flex flex-wrap items-center gap-2">
                <Link href="/train/exercises" className="hover:text-fg">
                  {t("detail.breadcrumb")}
                </Link>
                {ex.category ? (
                  <>
                    <span aria-hidden>·</span>
                    <Link
                      href={`/train/exercises?category=${ex.category}`}
                      className="hover:text-fg"
                    >
                      {t.has(`categories.${ex.category}`)
                        ? t(`categories.${ex.category}`)
                        : ex.category}
                    </Link>
                  </>
                ) : null}
                {ex.equipment ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>{t.has(`equipment.${ex.equipment}`) ? t(`equipment.${ex.equipment}`) : ex.equipment}</span>
                  </>
                ) : null}
                {ex.difficulty ? (
                  <>
                    <span aria-hidden>·</span>
                    <span>
                      {t.has(`difficulty.${ex.difficulty}`)
                        ? t(`difficulty.${ex.difficulty}`)
                        : ex.difficulty}
                    </span>
                  </>
                ) : null}
              </div>
              <PageTitle size="compact" title={`${ex.name}.`} />
              {ex.whyMatters ? (
                <p className="mt-4 max-w-2xl text-fg-dim text-copy">
                  {ex.whyMatters}
                </p>
              ) : null}
            </div>
          </div>
        </Container>
      </div>

      <Container className="py-10 md:py-14 space-y-14">
        {/* Hero: figure + cues */}
        <ExerciseHero
          name={ex.name}
          primary={ex.primaryMuscles}
          secondary={ex.secondaryMuscles}
          tertiary={ex.tertiaryMuscles}
          phases={ex.phases}
          demoAssetUrl={ex.demoAssetUrl}
          defaultView={view}
          cues={ex.cues}
        />

        {/* AI form-check — opens FormCheckSheet pre-loaded with this
            exercise's cues + mistakes so Claude evaluates against the
            specific checklist rather than generic squat/bench principles. */}
        {youth ? null : (
        <section>
          <FormCheckTrigger
            exerciseId={ex.id}
            exerciseName={ex.name}
            cues={ex.cues}
            mistakes={ex.mistakes}
            quota={quota}
          />
        </section>
        )}

        {/* Mistakes */}
        {ex.mistakes.length > 0 ? (
          <section className="space-y-5">
            <h2 className="font-display text-section">{t("detail.mistakes")}</h2>
            <div className="card-bleed grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {ex.mistakes.map((m, i) => (
                <article
                  key={i}
                  className="relative surface-2 p-5"
                >
                  {/* Nord: Krop-streg i venstre kant. Glas og Grafit: ingen
                      (domænet er en prik, ikke en streg). */}
                  <span aria-hidden className="domain-stroke absolute -inset-y-px -left-px h-auto w-0.5" />
                  <div className="font-display text-card mb-2">
                    {m.title}
                  </div>
                  <p className="text-meta text-fg-dim">{m.body}</p>
                </article>
              ))}
            </div>
          </section>
        ) : null}

        {/* Setup + Progression/Regression */}
        <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {ex.setup ? (
            <InfoBlock eyebrow={t("detail.setup")} body={ex.setup} />
          ) : null}
          {ex.progression ? (
            <InfoBlock eyebrow={t("detail.progression")} body={ex.progression} />
          ) : null}
          {ex.regression ? (
            <InfoBlock eyebrow={t("detail.regression")} body={ex.regression} />
          ) : null}
        </section>
      </Container>
    </>
  );
}

function InfoBlock({ eyebrow, body }: { eyebrow: string; body: string }) {
  return (
    <div className="space-y-2">
      <h2 className="font-display text-section">{eyebrow}</h2>
      <p className="text-copy text-fg-dim">{body}</p>
    </div>
  );
}
