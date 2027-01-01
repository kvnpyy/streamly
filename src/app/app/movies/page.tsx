import { auth } from "@/auth";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { MoviesPageClient } from "./MoviesPageClient";

export default async function MoviesPage() {
  const session = await auth();
  let initialSourcesMode = false;
  if (session?.user?.id) {
    const [canUse, sourcesMode] = await Promise.all([
      resolveCanUseStreamSources(session),
      resolveSourcesModeActive(session),
    ]);
    initialSourcesMode = Boolean(canUse && sourcesMode);
  }
  return <MoviesPageClient initialSourcesMode={initialSourcesMode} />;
}