import { glasViewport } from "@/lib/design/glas-viewport";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import Container from "@/components/Container";
import PageTitle from "@/components/ui/PageTitle";
import { getSession } from "@/lib/auth";
import {
  getHeadCoachId,
  getOrCreateConversation,
  listMessages,
} from "@/lib/data/messages";
import { SUPABASE_ENABLED } from "@/lib/supabase/env";
import MessagesView from "@/components/chat/MessagesView";
import DualStreamMessages from "@/components/chat/DualStreamMessages";
import { demoDualStream } from "@/lib/data/message-streams";
import { demoEngineStrip } from "@/lib/adaptive/engine-strip";
import { loadDualStreamCopy } from "@/lib/ui/sprint-b-copy";
import { loadStripCopy } from "@/lib/ui/sprint-a-copy";

// Glas og Grafit (DESIGN.md): chrome in the surface colour, both modes.
export const generateViewport = glasViewport;

/**
 * Member-side chat. One thread with the head coach. Coaches reach
 * their inbox at /coach/members/[id] instead — they don't see their
 * own thread on this page (it'd be empty: a coach isn't anyone's
 * client).
 */
export default async function MessagesPage() {
  const member = await getSession();
  if (!member) redirect("/login");
  if (member.isCoach) redirect("/coach");

  // Resolve thread + initial messages on the server so the page
  // streams with content. The Realtime channel takes over for new
  // arrivals client-side.
  let conversationId: string | null = null;
  let initialMessages: Awaited<ReturnType<typeof listMessages>> = [];
  let coachHandle: string | null = null;

  if (SUPABASE_ENABLED) {
    const coachId = await getHeadCoachId();
    if (coachId) {
      conversationId = await getOrCreateConversation(member.id, coachId);
      if (conversationId) {
        initialMessages = await listMessages(conversationId);
      }
      // Pull coach handle for the header.
      const { createClient } = await import("@/lib/supabase/server");
      const supabase = await createClient();
      if (supabase) {
        const { data } = await supabase
          .from("members")
          .select("handle")
          .eq("id", coachId)
          .maybeSingle();
        coachHandle = data?.handle ?? null;
      }
    }
  }

  const t = await getTranslations("Messages.page");
  const [streamCopy, stripCopy] = await Promise.all([
    loadDualStreamCopy(),
    loadStripCopy(),
  ]);
  const demo = demoDualStream();

  return (
    <Container className="py-6 lg:py-12">
      <div className="pt-2 pb-4 mb-4 border-b border-[color:var(--page-rule,var(--line))]">
        <PageTitle
          kicker={t("eyebrow")}
          title={
            coachHandle
              ? t("titleWithCoach", { handle: coachHandle })
              : t("titleFallback")
          }
        />
        <p className="mt-2 text-fg-dim text-copy max-w-md">
          {t("subtitle")}
        </p>
      </div>

      <DualStreamMessages
        munk={SUPABASE_ENABLED ? [] : demo.munk}
        motor={demo.motor}
        copy={streamCopy}
        strip={demoEngineStrip()}
        stripCopy={stripCopy}
      >
        {SUPABASE_ENABLED ? (
          <MessagesView
            conversationId={conversationId}
            initialMessages={initialMessages}
            myMemberId={member.id}
            canSendVideo={false}
          />
        ) : null}
      </DualStreamMessages>
    </Container>
  );
}
