import { MOCK_EXERCISES } from "@/lib/data/exercise-mocks";
import type { Exercise } from "@/lib/data/exercises";
import { resolveSessionDemoAssetUrl } from "@/lib/data/session-demo-assets";
import type { ExerciseLibrary, Session } from "@/lib/workout";

/**
 * Map a published library row (or demo mock) onto the session
 * `ExerciseLibrary` slice — including the resolved demo loop URL.
 */
export function libraryFromExercise(ex: Exercise): ExerciseLibrary {
  return {
    exerciseId: ex.id,
    slug: ex.slug,
    cues: ex.cues,
    mistakes: ex.mistakes,
    primaryMuscles: ex.primaryMuscles,
    secondaryMuscles: ex.secondaryMuscles,
    tertiaryMuscles: ex.tertiaryMuscles,
    demoAssetUrl: resolveSessionDemoAssetUrl(ex.demoAssetUrl, ex.slug),
    phases: ex.phases,
  };
}

export function libraryFromMockSlug(slug: string): ExerciseLibrary | null {
  const mock = MOCK_EXERCISES.find((e) => e.slug === slug);
  return mock ? libraryFromExercise(mock) : null;
}

function mockByName(name: string) {
  const key = name.trim().toLowerCase();
  return MOCK_EXERCISES.find((e) => e.name.toLowerCase() === key) ?? null;
}

/**
 * Demo-mode TODAY_SESSION (and any other in-memory session) ships
 * with name + cue only. Attach the library join the connected path
 * would have hydrated — cues, muscles, phases, demoAssetUrl.
 *
 * Does not mutate the input. Unknown names stay library-less so the
 * legacy single-cue fallback still works.
 */
export function hydrateDemoSessionLibrary(session: Session): Session {
  return {
    ...session,
    exercises: session.exercises.map((ex) => {
      if (ex.library?.slug) {
        return {
          ...ex,
          library: {
            ...ex.library,
            demoAssetUrl: resolveSessionDemoAssetUrl(
              ex.library.demoAssetUrl,
              ex.library.slug,
            ),
            phases: ex.library.phases ?? [],
          },
        };
      }
      const mock = mockByName(ex.name);
      if (!mock) return ex;
      const library = libraryFromMockSlug(mock.slug);
      return library ? { ...ex, library } : ex;
    }),
  };
}
