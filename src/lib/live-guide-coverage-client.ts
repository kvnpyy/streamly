"use client";

import { iptvCatalogHeaders as catalogHeaders } from "@/lib/iptv-catalog-headers";
import type { LiveStream, XtreamCredentials } from "@/lib/xtream-types";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

export type LiveGuideCoverageSet = ReadonlySet<number>;

export async function fetchLiveGuideCoverage(
  creds: XtreamCredentials,
  channels: LiveStream[],
  signal?: AbortSignal
): Promise<LiveGuideCoverageSet> {
  if (!channels.length) return new Set();

  const res = await fetch("/api/live/catalog/guide-coverage", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...catalogHeaders(creds),
    },
    body: JSON.stringify({
      channels: channels.map((c) => ({
        stream_id: c.stream_id,
        name: c.name,
        epg_channel_id: c.epg_channel_id,
      })),
    }),
    signal,
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`guide-coverage ${res.status}`);
  }
  const data = (await res.json()) as { withGuide?: number[] };
  return new Set(
    Array.isArray(data.withGuide)
      ? data.withGuide.filter((id) => Number.isFinite(id))
      : []
  );
}

function guideCoverageQueryKey(
  creds: XtreamCredentials,
  streamIds: number[]
): string {
  if (streamIds.length <= 48) return streamIds.join(",");
  const head = streamIds.slice(0, 16).join(",");
  const tail = streamIds.slice(-16).join(",");
  return `${streamIds.length}:${head}:${tail}`;
}

export function useLiveGuideCoverageSet(
  creds: XtreamCredentials | null | undefined,
  channels: LiveStream[],
  enabled: boolean
) {
  const streamIds = useMemo(
    () => channels.map((c) => c.stream_id).sort((a, b) => a - b),
    [channels]
  );

  return useQuery({
    queryKey: [
      "live-guide-coverage",
      creds?.server ?? "",
      creds?.username ?? "",
      creds ? guideCoverageQueryKey(creds, streamIds) : "",
    ],
    queryFn: ({ signal }) => fetchLiveGuideCoverage(creds!, channels, signal),
    enabled: Boolean(enabled && creds && channels.length > 0),
    staleTime: 12 * 60 * 60 * 1000,
  });
}