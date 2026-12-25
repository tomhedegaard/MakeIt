import Link from "next/link";
import SectionHeader from "@/components/ui/SectionHeader";
import { cn } from "@/lib/utils";

/**
 * I dag on a rest day: the member already has a program, so the hero
 * names that program and says today is rest. The no-program empty
 * state stays on EmptyState.
 */
export default function RestDayCard({
  ariaLabel,
  eyebrow,
  title,
  body,
  actionHref,
  actionLabel,
  className,
}: {
  ariaLabel: string;
  eyebrow: string;
  title: string;
  body: string;
  actionHref: string;
  actionLabel: string;
  className?: string;
}) {
  return (
    <section
      data-card="primary"
      data-domain="body"
      data-dashboard="todaySession"
      data-today-rest=""
      aria-label={ariaLabel}
      className={cn("overflow-hidden", className)}
    >
      <div className="px-5 py-5">
        <SectionHeader eyebrow={eyebrow} title={title} className="mb-0" />
        <p className="mt-1 text-fg-dim text-meta md:text-copy">{body}</p>
        <div className="mt-3.5">
          <Link href={actionHref} className="btn btn-primary">
            {actionLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}
