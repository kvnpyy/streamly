import { auth } from "@/auth";
import {
  SESSION_COOKIE_NAME,
  decodeSessionCookiePayload,
} from "@/lib/auth-session-cookie";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { loadSourcesHomePersonalPrefs } from "@/lib/sources-home-personal-server";
import { cookies } from "next/headers";
import { MoviesPageClient } from "./MoviesPageClient";

export default async function MoviesPage() {
  const session = await auth();
  let initialSourcesMode = false;
  let initialPersonal;
  if (session?.user?.id) {
    const [canUse, sourcesMode] = await Promise.all([
      resolveCanUseStreamSources(session),
      resolveSourcesModeActive(session),
    ]);
    initialSourcesMode = Boolean(canUse && sourcesMode);
    if (initialSourcesMode) {
      const jar = await cookies();
      const creds = decodeSessionCookiePayload(
        jar.get(SESSION_COOKIE_NAME)?.value ?? ""
      );
      initialPersonal = await loadSourcesHomePersonalPrefs(
        session.user.id,
        creds ?? undefined
      );
    }
  }
  return (
    <MoviesPageClient
      initialSourcesMode={initialSourcesMode}
      initialPersonal={initialPersonal}
    />
  );
}