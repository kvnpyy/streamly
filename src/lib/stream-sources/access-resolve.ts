import "server-only";

import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import {
  listGrantedSourceLabelsForSession,
  resolveSourcesModeActive,
} from "@/lib/stream-sources/mode";
import { readStreamSourcesSiteOptions } from "@/lib/stream-sources/settings";
import type { StreamSourcesAccessPayload } from "@/lib/stream-sources/types";
import type { Session } from "next-auth";

export type { StreamSourcesAccessPayload };

export async function resolveStreamSourcesAccess(
  session: Session | null
): Promise<StreamSourcesAccessPayload> {
  const [canUse, sourcesMode, grantedSources, options] = await Promise.all([
    resolveCanUseStreamSources(session),
    resolveSourcesModeActive(session),
    listGrantedSourceLabelsForSession(session),
    readStreamSourcesSiteOptions(),
  ]);
  return {
    canUse,
    sourcesMode,
    grantedSources: canUse ? grantedSources : [],
    iptvFallbackEnabled: options.iptvFallbackEnabled,
    braveEmbedProxyEnabled: options.braveEmbedProxyEnabled,
  };
}