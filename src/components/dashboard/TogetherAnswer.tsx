"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { logLifestyleEvent } from "@/app/(app)/hrv/lifestyle-actions";

/** The two answers to the weekly together question (report change 8). */
export default function TogetherAnswer() {
  const t = useTranslations("Dashboard.morningSignal.together");
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function answer(withOthers: boolean) {
    if (pending) return;
    startTransition(async () => {
      const res = await logLifestyleEvent("together", { with: withOthers });
      if (res.ok) router.refresh();
    });
  }

  return (
    <div role="group" aria-label={t("group")} className="flex flex-wrap gap-2" data-together-answer>
      <button type="button" aria-disabled={pending} onClick={() => answer(true)} className="text-meta border border-line-strong rounded-full px-3 py-1.5 lift touch-app">
        {t("yes")}
      </button>
      <button type="button" aria-disabled={pending} onClick={() => answer(false)} className="text-meta text-fg-dim border border-line-strong rounded-full px-3 py-1.5 lift touch-app">
        {t("no")}
      </button>
    </div>
  );
}
