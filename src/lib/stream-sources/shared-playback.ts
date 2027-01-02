import "server-only";

import {
  buildEmbedProxyUrl,
  createEmbedProxyToken,
} from "@/lib/stream-sources/embed-proxy";
import { buildDirectSourceProxyUrl } from "@/lib/xtream";
import type { ResolvedPlaybackStream } from "@/lib/stream-sources/types";

export type SharedResolvedStream = {
  url: string;
  sourceLabel: string;
  embed?: boolean;
  proxyUrl?: string;
  /** Sources catalog id for embed challenged persistence (app origin). */
  embedSourceId?: string;
  /** HTTPS new-tab URL (matches signed proxy token `d`). */
  embedNewTabUrl?: string;
};

function httpsEmbedNewTabUrl(url: string): string | undefined {
  if (!url.startsWith("https:")) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}

export function toSharedPlaybackStreams(
  rows: ResolvedPlaybackStream[],
  opts?: { userId?: string | null; braveEmbedProxyEnabled?: boolean }
): SharedResolvedStream[] {
  return rows.map((row) => {
    const embed = row.embed === true;
    let proxyUrl: string | undefined;
    if (embed && opts?.braveEmbedProxyEnabled && opts.userId) {
      const token = createEmbedProxyToken({
        userId: opts.userId,
        sourceId: row.sourceId,
        directUrl: row.url,
      });
      proxyUrl = buildEmbedProxyUrl(token, row.url) ?? undefined;
    }
    const newTabUrl = embed ? httpsEmbedNewTabUrl(row.url) : undefined;
    return {
      url: embed ? row.url : buildDirectSourceProxyUrl(row.url),
      sourceLabel: row.sourceName,
      embed,
      ...(embed ? { embedSourceId: row.sourceId } : {}),
      ...(newTabUrl ? { embedNewTabUrl: newTabUrl } : {}),
      ...(proxyUrl ? { proxyUrl } : {}),
    };
  });
}

export function assertNoSourceConfigLeak(payload: unknown, forbidden: string[]): void {
  const text = JSON.stringify(payload);
  for (const needle of forbidden) {
    if (needle && text.includes(needle)) {
      throw new Error(`Response would leak source config: ${needle}`);
    }
  }
}
