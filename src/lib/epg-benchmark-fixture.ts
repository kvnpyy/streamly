/**
 * Synthetic ~2k channel benchmark (no real playlist data).
 */

import { getIptvOrgEpgIndex } from "@/lib/iptv-org-epg-index";
import {
  createEmptyXmltvIndex,
  drainXmltvBuffer,
  type XmltvCountryIndex,
} from "@/lib/xmltv-stream-parse";

export type BenchmarkChannel = {
  id: number;
  name: string;
  tvgId?: string;
  epgChannelId?: string;
  countryCode?: string;
  /** When set, we expect a programme match in the paired XMLTV index. */
  expectMatch: boolean;
  /** Expected XMLTV channel id when expectMatch (epg.pw-style numeric). */
  expectedXmltvId?: string;
  iptvOrgChannelId?: string;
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

/** Deterministic epg.pw-style numeric XMLTV channel id for an iptv-org row. */
export function epgPwNumericChannelId(iptvOrgChannelId: string): string {
  let h = 0;
  for (let i = 0; i < iptvOrgChannelId.length; i++) {
    h = (Math.imul(31, h) + iptvOrgChannelId.charCodeAt(i)) >>> 0;
  }
  return String(400_000 + (h % 599_000));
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
    const xmltvId = epgPwNumericChannelId(channelId);
    const tpl = pick(NAME_TEMPLATES, id);
    const useTvg = id % 3 === 0;
    const useEpgId = id % 5 === 0;
    out.push({
      id: id++,
      name: tpl(row.n),
      tvgId: useTvg ? xmltvId : undefined,
      epgChannelId: useEpgId ? xmltvId : undefined,
      countryCode: "US",
      expectMatch: true,
      expectedXmltvId: xmltvId,
      iptvOrgChannelId: channelId,
    });
    if (out.length >= targetSize - NOISY_EXTRA.length * 25) break;
  }

  for (const [channelId, row] of otherIds) {
    if (out.length >= targetSize - 80) break;
    const xmltvId = epgPwNumericChannelId(channelId);
    out.push({
      id: id++,
      name: `|${row.c}| ${row.n} HD`,
      tvgId: id % 2 === 0 ? xmltvId : undefined,
      countryCode: row.c,
      expectMatch: true,
      expectedXmltvId: xmltvId,
      iptvOrgChannelId: channelId,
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

export function formatXmltvTimestamp(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}` +
    `${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())} +0000`
  );
}

export function buildMiniXmltvForBenchmarkFromPlaylist(
  playlist: BenchmarkChannel[],
  nowSec: number
): string {
  const orgIds = [
    ...new Set(
      playlist
        .map((ch) => ch.iptvOrgChannelId)
        .filter((id): id is string => Boolean(id))
    ),
  ];
  return buildMiniXmltvForBenchmark(orgIds, nowSec);
}

export function buildMiniXmltvForBenchmark(
  iptvOrgChannelIds: string[],
  nowSec: number
): string {
  const lines: string[] = ['<?xml version="1.0"?>', "<tv>"];
  const numericIds: string[] = [];
  for (const orgId of iptvOrgChannelIds) {
    const row = getIptvOrgEpgIndex().byId[orgId];
    const title = row?.n ?? orgId;
    const cid = epgPwNumericChannelId(orgId);
    numericIds.push(cid);
    lines.push(
      `<channel id="${cid}"><display-name>${title}</display-name></channel>`
    );
  }
  const start = formatXmltvTimestamp(nowSec - 300);
  const stop = formatXmltvTimestamp(nowSec + 7200);
  for (const cid of numericIds) {
    lines.push(
      `<programme channel="${cid}" start="${start}" stop="${stop}"><title>Benchmark show</title></programme>`
    );
  }
  lines.push("</tv>");
  return lines.join("");
}

/** Build a large XMLTV document with realistic programme rows (honest perf bench). */
export function buildLargeRealisticXmltvPayload(
  iptvOrgChannelIds: string[],
  nowSec: number
): string {
  const padTarget =
    process.env.STREAM_EPG_BENCH_LARGE === "1"
      ? 100 * 1024 * 1024
      : 2 * 1024 * 1024;
  const core = buildMiniXmltvForBenchmark(iptvOrgChannelIds, nowSec);
  if (core.length >= padTarget) return core;

  const start = formatXmltvTimestamp(nowSec - 300);
  const stop = formatXmltvTimestamp(nowSec + 3600);
  const fillerChannelCount = 400;
  const parts = [core.replace("</tv>", "")];
  for (let i = 0; i < fillerChannelCount; i++) {
    parts.push(
      `<channel id="benchpad${i}"><display-name>Bench pad ${i}</display-name></channel>`
    );
  }
  const oldStart = formatXmltvTimestamp(nowSec - 120 * 86_400);
  const oldStop = formatXmltvTimestamp(nowSec - 119 * 86_400);
  const programmeUnit =
    `<programme channel="benchpad0" start="${oldStart}" stop="${oldStop}">` +
    `<title>Regional news</title>` +
    `<desc>${"Local coverage and highlights. ".repeat(12)}</desc>` +
    `</programme>`;
  const joined = parts.join("");
  const need = Math.max(0, padTarget - joined.length);
  const reps = Math.ceil(need / programmeUnit.length);
  return `${joined}${programmeUnit.repeat(reps)}</tv>`;
}

/** Stream-parse a ~100 MB bench payload without retaining the full XML string. */
export function parseLargeBenchmarkXmltvIncremental(
  iptvOrgChannelIds: string[],
  nowSec: number,
  targetBytes = 100 * 1024 * 1024,
  chunkSize = 64 * 1024
): XmltvCountryIndex {
  const index = createEmptyXmltvIndex("US");
  const core = buildMiniXmltvForBenchmark(iptvOrgChannelIds, nowSec);
  const coreBody = core.replace("</tv>", "");
  const oldStart = formatXmltvTimestamp(nowSec - 120 * 86_400);
  const oldStop = formatXmltvTimestamp(nowSec - 119 * 86_400);
  const programmeUnit =
    `<programme channel="benchpad0" start="${oldStart}" stop="${oldStop}">` +
    `<title>Regional news</title>` +
    `<desc>${"Local coverage and highlights. ".repeat(12)}</desc>` +
    `</programme>`;

  let carry = "";
  const opts = { nowSec };
  let fed = 0;
  for (let off = 0; off < coreBody.length; off += chunkSize) {
    carry = drainXmltvBuffer(
      index,
      carry + coreBody.slice(off, off + chunkSize),
      opts
    );
    fed += Math.min(chunkSize, coreBody.length - off);
  }
  while (fed < targetBytes) {
    carry = drainXmltvBuffer(index, carry + programmeUnit, opts);
    fed += programmeUnit.length;
  }
  carry = drainXmltvBuffer(index, `${carry}</tv>`, opts);
  void carry;
  return index;
}