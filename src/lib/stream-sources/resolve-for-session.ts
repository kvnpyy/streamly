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

export async function listResolvableSourcesForSession(
  session: Session | null,
  onlySourceIds?: string[]
) {
  if (!session?.user?.id) return [];
  const all = await listAdminStreamSources();
  const admin = await resolveStreamlyAdminFromDb(session);
  let list = all;
  if (!admin) {
    const granted = new Set(await grantedSourceIdsForUser(session.user.id));
    list = all.filter((s) => granted.has(s.id));
  }
  if (onlySourceIds?.length) {
    const pick = new Set(onlySourceIds);
    list = list.filter((s) => pick.has(s.id));
  }
  return list.filter((s) => s.enabled && s.baseUrl);
}

export async function resolveCatalogPlaybackForSession(
  session: Session | null,
  ref: CatalogPlaybackRef,
  onlySourceIds?: string[]
) {
  const sources = await listResolvableSourcesForSession(session, onlySourceIds);
  return resolveCatalogStreamsParallel(sources, ref, defaultFetchWithTimeout);
}