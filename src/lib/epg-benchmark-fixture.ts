/**
 * Synthetic ~2k channel benchmark (no real playlist data).
 */

import { getIptvOrgEpgIndex } from "@/lib/iptv-org-epg-index";

export type BenchmarkChannel = {
  id: number;
  name: string;
  tvgId?: string;
  epgChannelId?: string;
  countryCode?: string;
  /** When set, we expect a programme match in the paired XMLTV index. */
  expectMatch: boolean;
};

const NAME_TEMPLATES = [
  (label: string) => `[USA] ${label} HD`,
  (label: string) => `US: ${label} (1080p)`,
  (label: string) => `${label} FHD`,
  (label: string) => `|US| ${label}`,
  (label: string) => `${label} +1`,
  (label: string) => `${label} East`,
  (label: string) => `${label} HD`,
  (label: string) => label,
  (label: string) => `[EN] ${label} 4K`,
  (label: string) => `USA - ${label} HEVC`,
];

const NOISY_EXTRA = [
  "News 24",
  "Random Stream 8832",
  "Local Channel ZZZ",
  "TEST FEED OFFLINE",
];

function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length]!;
}

export function buildEpgBenchmarkPlaylist(targetSize = 2000): BenchmarkChannel[] {
  const { byId } = getIptvOrgEpgIndex();
  const usIds = Object.entries(byId)
    .filter(([, row]) => row.c === "US")
    .slice(0, 900);
  const otherIds = Object.entries(byId)
    .filter(([, row]) => row.c !== "US")
    .slice(0, 400);

  const out: BenchmarkChannel[] = [];
  let id = 1;

  for (const [channelId, row] of usIds) {
    const tpl = pick(NAME_TEMPLATES, id);
    const useTvg = id % 3 === 0;
    const useEpgId = id % 5 === 0;
    out.push({
      id: id++,
      name: tpl(row.n),
      tvgId: useTvg ? channelId : undefined,
      epgChannelId: useEpgId ? channelId : undefined,
      countryCode: "US",
      expectMatch: true,
    });
    if (out.length >= targetSize - NOISY_EXTRA.length * 25) break;
  }

  for (const [channelId, row] of otherIds) {
    if (out.length >= targetSize - 80) break;
    out.push({
      id: id++,
      name: `|${row.c}| ${row.n} HD`,
      tvgId: id % 2 === 0 ? channelId : undefined,
      countryCode: row.c,
      expectMatch: true,
    });
  }

  while (out.length < targetSize) {
    const label = pick(NOISY_EXTRA, out.length);
    out.push({
      id: id++,
      name: `${label} ${out.length}`,
      countryCode: "US",
      expectMatch: false,
    });
  }

  return out.slice(0, targetSize);
}

export function buildMiniXmltvForBenchmark(
  channelIds: string[],
  nowSec: number
): string {
  const lines: string[] = ['<?xml version="1.0"?>', "<tv>"];
  for (const cid of channelIds) {
    const row = getIptvOrgEpgIndex().byId[cid];
    const title = row?.n ?? cid;
    lines.push(
      `<channel id="${cid}"><display-name>${title}</display-name></channel>`
    );
  }
  const start = formatXmltv(nowSec - 300);
  const stop = formatXmltv(nowSec + 7200);
  for (const cid of channelIds) {
    lines.push(
      `<programme channel="${cid}" start="${start}" stop="${stop}"><title>Benchmark show</title></programme>`
    );
  }
  lines.push("</tv>");
  return lines.join("");
}

function formatXmltv(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())} +0000`
  );
}