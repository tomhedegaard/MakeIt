import AppLoadingSkeleton from "@/components/app/AppLoadingSkeleton";
import LoadingTheme from "@/components/app/LoadingTheme";

/** Session loading is dark like the session, so it never flashes light. */
export default function SessionLoading() {
  return (
    <LoadingTheme>
      <AppLoadingSkeleton />
    </LoadingTheme>
  );
}
