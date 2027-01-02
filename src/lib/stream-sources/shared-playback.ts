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
  embedSandbox?: boolean;
};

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
      });
      proxyUrl = buildEmbedProxyUrl(token, row.url) ?? undefined;
    }
    return {
      url: embed ? row.url : buildDirectSourceProxyUrl(row.url),
      sourceLabel: row.sourceName,
      embed,
      ...(row.embedSandbox === false ? { embedSandbox: false } : {}),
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
