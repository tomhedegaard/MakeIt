import { redirect } from "next/navigation";
import ThemeScope from "@/components/ui/ThemeScope";
import { GLAS_VIEWPORT } from "@/lib/design/glas-viewport";
import { getSession } from "@/lib/auth";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import { isYouthAccount } from "@/lib/youth/account";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const viewport = GLAS_VIEWPORT;

export default async function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The adult onboarding asks for max lifts and goals; a MakeIt Ung
  // account goes to the app, which shows its own screen.
  const member = SUPABASE_ENABLED ? await getSession() : null;
  if (member && (await isYouthAccount(member.id))) redirect("/dashboard");

  return (
    <ThemeScope theme="glas" className="relative z-10 min-h-dvh">
      {children}
    </ThemeScope>
  );
}
