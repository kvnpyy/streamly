import "server-only";

import {
  defaultFetchWithTimeout,
  resolveCatalogStreamsParallel,
} from "@/lib/stream-sources/resolver";
import { grantedSourceIdsForUser } from "@/lib/stream-sources/grants";
import { listAdminStreamSources } from "@/lib/stream-sources/store";
import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";
import { resolveStreamlyAdminFromDb } from "@/lib/streamly-admin-resolve";
import type { Session } from "next-auth";

export async function listResolvableSourcesForSession(session: Session | null) {
  if (!session?.user?.id) return [];
  const all = await listAdminStreamSources();
  const admin = await resolveStreamlyAdminFromDb(session);
  if (admin) return all;
  const granted = new Set(await grantedSourceIdsForUser(session.user.id));
  return all.filter((s) => granted.has(s.id));
}

export async function resolveCatalogPlaybackForSession(
  session: Session | null,
  ref: CatalogPlaybackRef
) {
  const sources = await listResolvableSourcesForSession(session);
  return resolveCatalogStreamsParallel(sources, ref, defaultFetchWithTimeout);
}