import type { Metadata } from "next";
import { TODAY_SESSION } from "@/lib/workout";
import ThemeScope from "@/components/ui/ThemeScope";
import { COMPANY } from "@/lib/company";
import { notFound } from "next/navigation";
import SessionClient from "./SessionClient";
import SessionPreview from "./SessionPreview";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import { getFullSession } from "@/lib/data/session";
import { hydrateDemoSessionLibrary } from "@/lib/data/session-library";
import { getSession } from "@/lib/auth";
import {
  FORM_CHECK_LIMIT,
  type FormCheckQuota,
} from "@/lib/data/form-check-quota";
import { getFormCheckQuota } from "@/lib/data/form-check-quota-server";
import { getActiveAdaptationForSession } from "@/lib/data/adaptive";
import { applyAdaptationToSession } from "@/lib/adaptive/apply";
import { getTodaysReadinessNudge } from "@/lib/data/hrv";
import { sessionViewport, youthViewer } from "@/lib/design/glas-viewport";
import { copenhagenTodayIso } from "@/lib/dates/copenhagen";
import { isStaleSessionDate } from "@/lib/dashboard/pick-today-session";
import { getTodayCard } from "@/lib/data/dashboard";
import StaleSessionGate from "./StaleSessionGate";

// The live session is always dark (DESIGN.md): Grafit, and Nord's Nat for
// MakeIt Ung, which has not moved. The browser chrome follows.
export const generateViewport = sessionViewport;

// Overrides the (app) layout's appleWebApp wholesale (shallow merge).
export const metadata: Metadata = {
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: COMPANY.name },
};

// AppShell's immersive wrapper is not flex, so min-h-dvh (not flex-1)
// keeps the light app background from showing under short content.
function Dark({ youth, children }: { youth: boolean; children: React.ReactNode }) {
  return (
    <ThemeScope theme={youth ? "nat" : "grafit"} className="min-h-dvh">
      {children}
    </ThemeScope>
  );
}

export default async function SessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ resume?: string }>;
}) {
  const { id } = await params;
  const { resume } = await searchParams;
  const youth = Boolean(await youthViewer());

  if (SUPABASE_ENABLED) {
    const member = await getSession();
    if (!member) notFound();
    const session = await getFullSession(id, member.id);
    if (!session) notFound();

    const todayIso = copenhagenTodayIso();
    const stale =
      (session.status === "scheduled" || session.status === "active") &&
      isStaleSessionDate(session.scheduledFor, todayIso);
    if (stale && resume !== "1") {
      const todayCard = await getTodayCard(member.id);
      return (
        <Dark youth={youth}>
          <StaleSessionGate
            session={session}
            todaySessionId={todayCard?.id ?? null}
            youth={youth}
          />
        </Dark>
      );
    }

    // Scheduled (not-yet-started) sessions render the read-only
    // preview. The "Start session" button flips status to "active"
    // and revalidates — the next render falls through to
    // SessionClient automatically.
    if (session.status === "scheduled") {
      return (
        <Dark youth={youth}>
          <SessionPreview session={session} youth={youth} />
        </Dark>
      );
    }

    const [quota, readinessNudge, adaptation] = await Promise.all([
      getFormCheckQuota(member.id, member.tier),
      getTodaysReadinessNudge(member.id),
      getActiveAdaptationForSession(member.id, id),
    ]);
    // Apply the active adaptation server-side. SessionClient sees the
    // already-modified session shape (reduced top-set weight, optional
    // accessory sets, paused replacement) and renders the markers.
    const adaptedSession = applyAdaptationToSession(session, adaptation);
    return (
      <Dark youth={youth}>
        <SessionClient
          session={adaptedSession}
          formCheckQuota={quota}
          readinessNudge={readinessNudge}
          adaptation={adaptation}
        />
      </Dark>
    );
  }

  // Demo mode — only the static TODAY_SESSION resolves.
  // Hydrate library join (cues, muscles, bundled demo loop) the
  // connected path would have loaded via session_exercises.exercise_id.
  const session =
    id === TODAY_SESSION.id ? hydrateDemoSessionLibrary(TODAY_SESSION) : null;
  if (!session) notFound();
  if (session.status === "scheduled") {
    return (
      <Dark youth={youth}>
        <SessionPreview session={session} youth={youth} />
      </Dark>
    );
  }
  const quota: FormCheckQuota = {
    used: 0,
    limit: FORM_CHECK_LIMIT.Legend,
    remaining: FORM_CHECK_LIMIT.Legend,
    resetsAt: new Date().toISOString(),
    hasRemaining: true,
  };
  return (
    <Dark youth={youth}>
      <SessionClient
        session={session}
        formCheckQuota={quota}
        readinessNudge={null}
        adaptation={null}
      />
    </Dark>
  );
}
