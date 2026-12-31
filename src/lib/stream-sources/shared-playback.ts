import "server-only";

import { buildDirectSourceProxyUrl } from "@/lib/xtream";
import type { ResolvedPlaybackStream } from "@/lib/stream-sources/types";

export type SharedResolvedStream = {
  url: string;
  sourceLabel: string;
  embed?: boolean;
};

export function toSharedPlaybackStreams(
  rows: ResolvedPlaybackStream[]
): SharedResolvedStream[] {
  return rows.map((row) => ({
    url: row.embed ? row.url : buildDirectSourceProxyUrl(row.url),
    sourceLabel: row.sourceName,
    embed: row.embed === true,
  }));
}

/** Strip config fields — shared clients must not receive upstream addon URLs or ids. */
export function assertNoSourceConfigLeak(payload: unknown, forbidden: string[]): void {
  const text = JSON.stringify(payload);
  for (const needle of forbidden) {
    if (needle && text.includes(needle)) {
      throw new Error(`Response would leak source config: ${needle}`);
    }
  }
}