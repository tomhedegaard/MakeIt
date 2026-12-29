import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getSession, signOutLeftoverAuthUser, type Member } from "@/lib/auth";
import { BALANCED_PROGRAM_CODE } from "@/lib/data/program-generator";
import { createClient } from "@/lib/supabase/server";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import OnboardingClient from "./OnboardingClient";

export async function generateMetadata() {
  const t = await getTranslations("Onboarding");
  return { title: t("metaTitle") };
}

/**
 * The goal "Balanceret sundhed" shows once its program is published, so
 * publishing in the coach studio is the only switch.
 */
async function balancedProgramPublished(): Promise<boolean> {
  const supabase = await createClient();
  if (!supabase) return true; // Demo: show the whole flow.
  const { data } = await supabase
    .from("programs")
    .select("id")
    .eq("code", BALANCED_PROGRAM_CODE)
    .eq("is_published", true)
    .maybeSingle();
  return Boolean(data);
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ err?: string }>;
}) {
  const member = await getSession();
  if (!member) {
    const leftover = await signOutLeftoverAuthUser();
    redirect(leftover ? "/login?err=invite" : "/login");
  }

  // Connected mode: if already onboarded, go straight to dashboard.
  // Demo mode lets you replay the flow at /onboarding for design QA —
  // the mock member is onboarded by default (see app layout).
  const m = member as Member & { onboardedAt?: string | null };
  if (SUPABASE_ENABLED && m.onboardedAt) redirect("/dashboard");

  const { err } = await searchParams;
  return (
    <OnboardingClient
      memberHandle={member.handle}
      err={err}
      balancedAvailable={await balancedProgramPublished()}
    />
  );
}
