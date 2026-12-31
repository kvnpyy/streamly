import "server-only";

import { auth } from "@/auth";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { privateJson } from "@/lib/private-api";
import type { Session } from "next-auth";

export async function requireCatalogSourcesSession(): Promise<
  Session | Response
> {
  const session = await auth();
  if (!session?.user?.id) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const [canUse, sourcesMode] = await Promise.all([
    resolveCanUseStreamSources(session),
    resolveSourcesModeActive(session),
  ]);
  if (!canUse) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }
  if (!sourcesMode) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }
  return session;
}