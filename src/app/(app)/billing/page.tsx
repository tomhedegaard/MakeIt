import { getTranslations } from "next-intl/server";
import Container from "@/components/Container";
import PageHeader from "@/components/app/PageHeader";
import SectionHeader from "@/components/ui/SectionHeader";
import { getSession } from "@/lib/auth";
import { pricing } from "@/lib/pricing";
import { STRIPE_ENABLED } from "@/lib/stripe";
import { getActiveSubscriptions, type ActiveSubscription } from "@/lib/data/billing";
import { startCheckoutAction, openPortalAction } from "./actions";
import { BILLING_MAILTO, COMPANY } from "@/lib/company";
import { isNativeRequest } from "@/lib/platform-server";
import { glasViewport } from "@/lib/design/glas-viewport";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const generateViewport = glasViewport;

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; canceled?: string; demo?: string; kind?: string; err?: string }>;
}) {
  const params = await searchParams;
  const member = (await getSession())!;

  const subs = STRIPE_ENABLED ? await getActiveSubscriptions(member.id) : null;
  const crew = subs?.crew ?? null;
  const oneOnOne = subs?.one_on_one ?? null;

  const t = await getTranslations("Billing");

  // Native shells must not render purchase UI (Apple 3.1.1 —
  // APP_STORE_PLAN Fase 2/5: v1-apps sælger ingenting). Members see
  // their subscription STATUS only; no prices, no checkout, no
  // external purchase links.
  if (await isNativeRequest()) {
    return (
      <>
        <PageHeader
          eyebrow={t("header.eyebrow")}
          title={t("header.title")}
          subtitle={t("native.subtitle")}
        />
        <Container className="py-8 lg:py-12 space-y-6">
          <section className="surface-2 card-bleed overflow-hidden">
            <div className="px-5 py-5 flex items-center justify-between gap-4">
              <SectionHeader eyebrow={t("crew.eyebrow")} title={t("crew.title")} className="mb-0" />
              <StatusPill sub={crew} t={t} />
            </div>
            {crew?.currentPeriodEnd ? (
              <div className="border-t hairline">
                <Cell
                  label={t("crew.nextBilling")}
                  value={new Date(crew.currentPeriodEnd).toLocaleDateString("da-DK")}
                />
              </div>
            ) : null}
          </section>

          {oneOnOne ? (
            <section className="surface-2 card-bleed overflow-hidden">
              <div className="px-5 py-5 flex items-center justify-between gap-4">
                <SectionHeader eyebrow={t("oneOnOne.eyebrow")} title={t("oneOnOne.title")} className="mb-0" />
                <StatusPill sub={oneOnOne} t={t} />
              </div>
            </section>
          ) : null}

          <p className="text-meta text-fg-faint">
            {t("native.note")}
          </p>
        </Container>
      </>
    );
  }

  // 1:1 add-on. A Crew member without 1:1 sees it first: the upgrade
  // is the main action, payment and cancellation sit in the portal.
  const upsell = Boolean(crew && crew.status !== "canceled" && (!oneOnOne || oneOnOne.status === "canceled"));
  const oneOnOneSection = (
    <section className="surface-2 card-bleed overflow-hidden">
      <div className="px-5 py-5 border-b hairline flex items-center justify-between gap-4">
        <SectionHeader eyebrow={t("oneOnOne.eyebrow")} title={t("oneOnOne.title")} className="mb-0" />
        <StatusPill sub={oneOnOne} t={t} />
      </div>

      <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x hairline">
        <Cell
          label={t("oneOnOne.price")}
          value={`${pricing.oneOnOne.amount} ${pricing.oneOnOne.currency} / ${pricing.oneOnOne.period}`}
        />
        <Cell
          label={t("oneOnOne.spots")}
          value={t("oneOnOne.spotsValue", { count: pricing.oneOnOne.spots })}
        />
      </div>

      <div className="p-5 flex flex-wrap gap-3">
        {oneOnOne && oneOnOne.status !== "canceled" ? (
          <form action={openPortalAction}>
            <button type="submit" className="btn">{t("oneOnOne.manage")}</button>
          </form>
        ) : (
          <form action={startCheckoutAction}>
            <input type="hidden" name="kind" value="one_on_one" />
            <button type="submit" className="btn btn-primary">
              {t("oneOnOne.apply")}
            </button>
          </form>
        )}
        <p className="text-meta text-fg-faint self-center">
          {t("oneOnOne.requiresCrew")}
        </p>
      </div>
    </section>
  );

  return (
    <>
      <PageHeader
        eyebrow={t("header.eyebrow")}
        title={t("header.title")}
        subtitle={t("header.subtitle")}
      />

      <Container className="py-8 lg:py-12 space-y-6">
        {params.success ? (
          <Banner kind="ok">{t("banners.success")}</Banner>
        ) : null}
        {params.canceled ? (
          <Banner>{t("banners.canceled")}</Banner>
        ) : null}
        {params.demo ? (
          <Banner>
            {t.rich("banners.demo", {
              code: (chunks) => <code>{chunks}</code>,
            })}
          </Banner>
        ) : null}
        {params.err ? (
          <Banner kind="warn">
            {t("banners.error", { err: params.err })}
          </Banner>
        ) : null}

        {upsell ? oneOnOneSection : null}

        {/* Crew membership */}
        <section className="surface-2 card-bleed overflow-hidden">
          <div className="px-5 py-5 border-b hairline flex items-center justify-between gap-4">
            <SectionHeader eyebrow={t("crew.eyebrow")} title={t("crew.title")} className="mb-0" />
            <StatusPill sub={crew} t={t} />
          </div>

          <div className="grid md:grid-cols-2 divide-y md:divide-y-0 md:divide-x hairline">
            <Cell label={t("crew.price")} value={`${pricing.member.amount} ${pricing.member.currency} / ${pricing.member.period}`} />
            <Cell
              label={t("crew.nextBilling")}
              value={
                crew?.currentPeriodEnd
                  ? new Date(crew.currentPeriodEnd).toLocaleDateString("da-DK")
                  : "-"
              }
            />
          </div>

          <div className="p-5 flex flex-wrap gap-3">
            {crew && crew.status !== "canceled" ? (
              <form action={openPortalAction}>
                <button type="submit" className="inline-flex min-h-11 items-center text-meta underline hover:text-fg">{t("crew.manage")}</button>
              </form>
            ) : (
              <form action={startCheckoutAction}>
                <input type="hidden" name="kind" value="crew" />
                <button type="submit" className="btn btn-primary">
                  {t("crew.activate")}
                </button>
              </form>
            )}
            <p className="text-meta text-fg-faint self-center">
              {t("crew.secureCheckout")}
            </p>
          </div>
        </section>

        {upsell ? null : oneOnOneSection}

        {/* Help */}
        <section className="surface-2 card-bleed p-5">
          <div className="eyebrow mb-2">{t("help.eyebrow")}</div>
          <p className="text-meta text-fg-dim mb-3">
            {t.rich("help.body", {
              link: (chunks) => (
                <a className="underline hover:text-fg" href={BILLING_MAILTO}>
                  {chunks}
                </a>
              ),
              email: COMPANY.emails.billing,
            })}
          </p>
        </section>
      </Container>
    </>
  );
}

function StatusPill({
  sub,
  t,
}: {
  sub: ActiveSubscription | null;
  t: Awaited<ReturnType<typeof getTranslations<"Billing">>>;
}) {
  if (!sub) {
    return (
      <span className="chip numeric text-micro px-2.5 py-1 shrink-0 text-fg-dim">
        {t("status.notActivated")}
      </span>
    );
  }
  const statusKey = `status.list.${sub.status}`;
  const label = t.has(statusKey) ? t(statusKey) : sub.status;
  const isOk = sub.status === "active" || sub.status === "trialing";
  return (
    <span
      className="chip numeric text-micro px-2.5 py-1 shrink-0 inline-flex items-center gap-1.5"
      style={{ color: isOk ? "var(--fg)" : "var(--fg-dim)" }}
    >
      {isOk ? <span className="size-1.5 rounded-full bg-fg" /> : null}
      {label}
      {sub.cancelAtPeriodEnd ? t("status.stopping") : ""}
    </span>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-5 py-4">
      <div className="eyebrow mb-1">{label}</div>
      <div className="text-copy">{value}</div>
    </div>
  );
}

function Banner({
  children,
  kind = "info",
}: {
  children: React.ReactNode;
  kind?: "info" | "ok" | "warn";
}) {
  const tone =
    kind === "ok" ? "border-line-bright" : kind === "warn" ? "border-line-strong" : "border-line";
  return (
    <div
      className={`surface-2 rounded-tile px-4 py-3 text-copy border ${tone}`}
    >
      {children}
    </div>
  );
}
