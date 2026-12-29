import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { formatSetTarget, type SetUnits } from "@/lib/programs/set-target";
import Container from "@/components/Container";
import PageTitle from "@/components/ui/PageTitle";
import SectionHeader from "@/components/ui/SectionHeader";
import { COMPANY } from "@/lib/company";
import { getSession } from "@/lib/auth";
import { MUSCLE_LABELS, type MuscleGroup } from "@/lib/data/muscle-groups";
import { getActiveProgram } from "@/lib/data/coaching";
import {
  getMemberProgramByCode,
  type ProgramDetailDay,
  type ProgramDetailExercise,
  type ProgramDetailSet,
} from "@/lib/data/program-detail";
import StartProgramButton from "@/app/(app)/coaching/StartProgramButton";
import { seedProgramCopyPath, seedProgramNamePath } from "@/lib/i18n/member-bodycopy";
import { memberAudience } from "@/lib/youth/account";

type Params = Promise<{ code: string }>;

export async function generateMetadata({ params }: { params: Params }) {
  const { code } = await params;
  const viewer = await getSession();
  const p = await getMemberProgramByCode(code, viewer ? await memberAudience(viewer.id) : "adult");
  const t = await getTranslations("ProgramDetail");
  const tCoach = await getTranslations("Coaching");
  const namePath = p ? seedProgramNamePath(p.code, p.name) : null;
  return {
    title: p
      ? `${namePath ? tCoach(namePath) : p.name} · ${p.code} · ${COMPANY.product}`
      : t("metaFallback"),
  };
}

export default async function ProgramDetailPage({
  params,
}: {
  params: Params;
}) {
  const { code } = await params;
  const member = await getSession();
  const program = await getMemberProgramByCode(code, member ? await memberAudience(member.id) : "adult");
  if (!program) notFound();

  const active = member ? await getActiveProgram(member.id) : null;
  const isThisActive = active?.programId === program.id;

  const t = await getTranslations("ProgramDetail");
  const tCoach = await getTranslations("Coaching");
  const seedPath = seedProgramCopyPath(program.code);
  const namePath = seedProgramNamePath(program.code, program.name);
  const name = namePath ? tCoach(namePath) : program.name;
  const type = seedPath ? tCoach(`${seedPath}.type`) : program.type;
  const level = seedPath
    ? tCoach(`${seedPath}.level`)
    : (program.level ?? t("meta.levelFallback"));
  const description = seedPath
    ? tCoach(`${seedPath}.description`)
    : program.description;

  return (
    <>
      <div className="border-b border-[color:var(--page-rule,var(--line))]">
        <Container className="py-8 md:py-12">
          <div className="eyebrow mb-3 flex flex-wrap items-center gap-2">
            <Link href="/coaching" className="hover:text-fg">
              {t("breadcrumb")}
            </Link>
            <span aria-hidden>·</span>
            <span>{program.code}</span>
            <span aria-hidden>·</span>
            <span>{type}</span>
          </div>
          <PageTitle title={`${name}.`} />
          {description ? (
            <p className="mt-4 max-w-2xl text-fg-dim text-copy">
              {description}
            </p>
          ) : null}

          <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-px bg-line border hairline rounded-tile overflow-hidden">
            <Meta label={t("meta.weeks")} value={program.weeks} />
            <Meta label={t("meta.days")} value={program.days.length} />
            <Meta
              label={t("meta.level")}
              value={level}
            />
            <Meta
              label={t("meta.coach")}
              value={program.coachName ?? t("meta.coachFallback")}
            />
          </div>
          <div className="mt-5 max-w-sm">
            {isThisActive ? (
              <Link href="/coaching" className="btn btn-sm">
                {t("alreadyActive")}
              </Link>
            ) : (
              <StartProgramButton
                programId={program.id}
                programName={name}
                hasOtherActive={Boolean(active)}
                hasDays={program.days.length > 0}
              />
            )}
          </div>
        </Container>
      </div>

      <Container className="py-10 md:py-14 space-y-10">
        <section>
          <SectionHeader eyebrow={t("template.eyebrow")} title={t("template.title", { weeks: program.weeks })} />
          <p className="mt-3 text-fg-dim text-copy max-w-xl">
            {t("template.body")}
          </p>
        </section>

        {program.days.length === 0 ? (
          <div className="surface-2 card-bleed p-8 text-meta text-fg-dim">
            {t("emptyDays")}
          </div>
        ) : (
          <ol className="space-y-6">
            {program.days.map((day) => (
              <DayCard key={day.id} day={day} />
            ))}
          </ol>
        )}
      </Container>
    </>
  );
}

function Meta({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="bg-bg-2 px-4 py-3">
      <div className="eyebrow mb-1">{label}</div>
      <div className="numeric text-section">{value}</div>
    </div>
  );
}

async function DayCard({ day }: { day: ProgramDetailDay }) {
  const t = await getTranslations("ProgramDetail");
  const setCount = day.exercises.reduce((a, e) => a + e.sets.length, 0);

  return (
    <li>
      <article className="surface-2 card-bleed overflow-hidden">
        <header className="px-5 pt-5 pb-4 border-b hairline">
          <div className="flex items-end justify-between gap-4 mb-2">
            <div className="min-w-0">
              <div className="eyebrow mb-1">
                {t("day.position", { position: day.position })}
              </div>
              <h3 className="font-display text-card">
                {day.dayLabel}
              </h3>
            </div>
            <div className="text-right shrink-0">
              <div className="numeric text-section">
                {day.estimatedMinutes ?? "-"}
                {day.estimatedMinutes ? (
                  <span className="text-fg-dim text-meta ml-0.5">m</span>
                ) : null}
              </div>
              <div className="eyebrow">{t("day.estTime")}</div>
            </div>
          </div>
          <p className="text-fg-dim text-meta md:text-copy">{day.title}</p>
          <div className="mt-3 flex items-center gap-3 text-micro text-fg-faint">
            <span>{t("day.exercises", { count: day.exercises.length })}</span>
            <span aria-hidden>·</span>
            <span>{t("day.sets", { count: setCount })}</span>
          </div>
        </header>

        <ul className="divide-y hairline">
          {day.exercises.map((ex, i) => (
            <ExerciseRow key={ex.id} ex={ex} index={i} />
          ))}
        </ul>
      </article>
    </li>
  );
}

async function ExerciseRow({
  ex,
  index,
}: {
  ex: ProgramDetailExercise;
  index: number;
}) {
  const t = await getTranslations("Session");
  const units = {
    reps: t("units.reps"),
    kg: t("units.kg"),
    sec: t("units.seconds"),
    min: t("units.minutes"),
    m: t("units.metres"),
  };
  const body = (
    <>
      <span className="numeric text-fg-faint text-micro w-6 shrink-0">
        {String(index + 1).padStart(2, "0")}
      </span>
      <div className="flex-1 min-w-0">
        <div className="text-copy text-fg/90 truncate">
          {ex.exerciseName}
        </div>
        <div className="mt-1 flex items-center gap-2 flex-wrap text-micro text-fg-faint">
          <span className="numeric">{formatSetScheme(ex.sets, units, t("targets.choose"))}</span>
          {ex.primaryMuscles.length > 0 ? (
            <>
              <span aria-hidden>·</span>
              <MuscleChips muscles={ex.primaryMuscles} />
            </>
          ) : null}
        </div>
      </div>
      {ex.slug ? (
        <span
          className="text-fg-dim shrink-0 text-micro"
          aria-hidden
        >
          →
        </span>
      ) : null}
    </>
  );

  return (
    <li>
      {ex.slug ? (
        <Link
          href={`/train/exercises/${ex.slug}`}
          className="flex items-center gap-3 px-5 py-3 lift"
        >
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 px-5 py-3">{body}</div>
      )}
    </li>
  );
}

function MuscleChips({ muscles }: { muscles: MuscleGroup[] }) {
  return (
    <span className="flex flex-wrap gap-1">
      {muscles.slice(0, 3).map((m) => (
        <span
          key={m}
          className="chip px-1.5 py-0.5 text-fg-dim"
        >
          {MUSCLE_LABELS[m]}
        </span>
      ))}
    </span>
  );
}

function formatSetScheme(sets: ProgramDetailSet[], units: SetUnits, choose: string): string {
  if (sets.length === 0) return "-";
  // Collapse identical sets: three of 5 reps, 100 kg, RPE 8 become
  // "3 × 5 reps · 100 kg · RPE 8". Mixed schemes are spelled out.
  const lines = sets.map((s) =>
    formatSetTarget(
      { reps: s.reps, weight: s.weight, rpe: s.rpe, seconds: s.seconds, distanceM: s.distance_m },
      units,
      { choose },
    ),
  );
  return lines.every((l) => l === lines[0]) ? `${sets.length} × ${lines[0]}` : lines.join(" · ");
}
