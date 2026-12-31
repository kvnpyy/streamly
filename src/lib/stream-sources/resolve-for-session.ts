import "server-only";

import {
  orderSourcesForPlayback,
  resolveSourcesSequential,
} from "@/lib/stream-sources/catalog-resolve-sequential";
import { defaultFetchWithTimeout } from "@/lib/stream-sources/resolver";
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
  return list.filter((s) => {
    if (!s.enabled) return false;
    if (s.protocol === "embed_player") {
      return Boolean(s.embedMovieUrlTemplate && s.embedTvUrlTemplate);
    }
    return Boolean(s.baseUrl);
  });
}

export async function resolveCatalogPlaybackForSession(
  session: Session | null,
  ref: CatalogPlaybackRef,
  onlySourceIds?: string[]
) {
  const sources = await listResolvableSourcesForSession(session);
  const preferId =
    onlySourceIds?.length === 1 ? onlySourceIds[0] : undefined;
  const ordered = orderSourcesForPlayback(sources, preferId);
  const active =
    onlySourceIds?.length && !preferId
      ? ordered.filter((s) => onlySourceIds.includes(s.id))
      : ordered;
  return resolveSourcesSequential(active, ref, defaultFetchWithTimeout, {
    userId: session?.user?.id ?? null,
  });
}