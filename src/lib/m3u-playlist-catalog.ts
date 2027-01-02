import "server-only";

import { buildLiveCategoryCounts } from "@/lib/live-category-counts";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
import { parseM3uPlaylistStream } from "@/lib/m3u-playlist-parse";
import type { Category, LiveStream } from "@/lib/xtream-types";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { fetchXtreamPanelWithRetry } from "@/lib/xtream-upstream-fetch";
import {
  finalizeLiveCatalogAsync,
  MAX_SERVER_LIVE_CATALOG_STREAMS,
} from "@/lib/xtream-live-catalog";

const M3U_UA =
  "Mozilla/5.0 (compatible; Streamly/1.0; +https://streamly.app)";

function stableStreamId(streamUrl: string, index: number): number {
  const h = createHash("sha256").update(streamUrl, "utf8").digest();
  const n = h.readUInt32BE(0);
  return n === 0 ? index + 1 : n;
}

function categoriesFromChannels(
  channels: { groupTitle: string }[]
): { categories: Category[]; groupToCategoryId: Map<string, string> } {
  const groupToCategoryId = new Map<string, string>();
  const categories: Category[] = [];
  let nextId = 1;
  for (const ch of channels) {
    const title = ch.groupTitle.trim() || "Uncategorized";
    if (!groupToCategoryId.has(title)) {
      const id = String(nextId++);
      groupToCategoryId.set(title, id);
      categories.push({
        category_id: id,
        category_name: title,
        parent_id: 0,
      });
    }
  }
  return { categories, groupToCategoryId };
}

function liveStreamsFromM3uChannels(
  channels: import("@/lib/m3u-playlist-parse").M3uParsedChannel[],
  groupToCategoryId: Map<string, string>
): LiveStream[] {
  const streams: LiveStream[] = [];
  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i];
    const groupTitle = ch.groupTitle.trim() || "Uncategorized";
    const category_id = groupToCategoryId.get(groupTitle) ?? "1";
    streams.push({
      num: i + 1,
      name: ch.name,
      stream_type: "live",
      stream_id: stableStreamId(ch.streamUrl, i),
      stream_icon: ch.tvgLogo ?? "",
      epg_channel_id: ch.tvgId,
      added: "",
      category_id,
      tv_archive: 0,
      direct_source: ch.streamUrl,
    });
  }
  return streams;
}

export async function fetchM3uPlaylistResponse(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<Response> {
  const res = await fetchXtreamPanelWithRetry(
    playlistUrl,
    {
      method: "GET",
      headers: {
        "User-Agent": M3U_UA,
        Accept: "application/vnd.apple.mpegurl, audio/mpegurl, */*",
      },
      cache: "no-store",
      signal,
    },
    { attempts: 2 }
  );
  return res;
}

export async function verifyPlainM3uPlaylistUrl(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  let res: Response;
  try {
    res = await fetchM3uPlaylistResponse(playlistUrl, signal);
  } catch {
    return { ok: false, error: "Could not download the M3U playlist." };
  }
  if (!res.ok) {
    return {
      ok: false,
      error: `Playlist server returned HTTP ${res.status}.`,
    };
  }
  if (!res.body) {
    return { ok: false, error: "Playlist response had no body." };
  }
  const nodeStream = Readable.fromWeb(
    res.body as import("stream/web").ReadableStream
  );
  const parsed = await parseM3uPlaylistStream(nodeStream, { signal });
  if (parsed.stats.liveCount < 1) {
    return {
      ok: false,
      error: "No live channels found in the M3U playlist.",
    };
  }
  return { ok: true };
}

export async function fetchLiveCatalogFromM3uPlaylist(
  playlistUrl: string,
  opts?: { signal?: AbortSignal }
): Promise<{
  categories: Category[];
  streams: LiveStream[];
  countByCategoryId: Record<string, number>;
  streamIdsByCategory: Record<string, number[]>;
}> {
  const signal = opts?.signal;
  const res = await fetchM3uPlaylistResponse(playlistUrl, signal);
  if (!res.ok) {
    throw new Error(`M3U playlist HTTP ${res.status}`);
  }
  if (!res.body) {
    throw new Error("M3U playlist response had no body.");
  }
  const nodeStream = Readable.fromWeb(
    res.body as import("stream/web").ReadableStream
  );
  const { channels } = await parseM3uPlaylistStream(nodeStream, { signal });
  const { categories, groupToCategoryId } = categoriesFromChannels(channels);
  const rawStreams = liveStreamsFromM3uChannels(channels, groupToCategoryId);
  const streams = await finalizeLiveCatalogAsync(
    rawStreams,
    signal,
    MAX_SERVER_LIVE_CATALOG_STREAMS
  );
  const allowed = new Set(categories.map((c) => String(c.category_id)));
  return {
    categories,
    streams,
    countByCategoryId: buildLiveCategoryCounts(streams, {
      hideAdult: false,
      parentalUnlocked: true,
      allowedCatIds: allowed,
    }),
    streamIdsByCategory: buildStreamIdsByCategory(streams),
  };
}