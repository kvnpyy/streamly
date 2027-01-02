#!/usr/bin/env node
/**
 * Build a compact iptv-org channel + guide index for EPG matching.
 * Sources: https://iptv-org.github.io/api/channels.json & guides.json (CC0).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, "../src/data/iptv-org-epg-index.json");

const CHANNELS_URL = "https://iptv-org.github.io/api/channels.json";
const GUIDES_URL = "https://iptv-org.github.io/api/guides.json";

/** Same rules as epg-normalize.ts (keep in sync). */
function normalizeChannelName(input) {
  return (input || "")
    .toLowerCase()
    .replace(/^\s*[\[\(][^\]\)]+[\]\)]\s*/g, " ")
    .replace(/^\s*\|?\s*[a-z]{2,3}\s*\|+\s*/g, " ")
    .replace(/^\s*[a-z]{2,3}\s*[-–|:]\s*/g, " ")
    .replace(/\s*\+\s*1\b/gi, " ")
    .replace(/\b(4k|uhd|fhd|fullhd|hevc|h\.?265|hd\+?|hd|sd)\b/gi, " ")
    .replace(/\b(timeshift|ts|delay|catch\s*up|catchup|replay)\b/gi, " ")
    .replace(/\beastern\b/gi, "east")
    .replace(/\bwestern\b/gi, "west")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": "streamly-epg-index-build/1.0" },
  });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return res.json();
}

async function main() {
  console.log("Fetching iptv-org API…");
  const [channels, guides] = await Promise.all([
    fetchJson(CHANNELS_URL),
    fetchJson(GUIDES_URL),
  ]);

  const guideChannelIds = new Set();
  for (const g of guides) {
    if (g.channel) guideChannelIds.add(g.channel);
  }

  /** @type {Record<string, { c: string, n: string, a?: string[] }>} */
  const byId = {};
  /** @type {Record<string, Record<string, string[]>>} */
  const byCountryName = {};

  const addName = (country, norm, id) => {
    if (!norm || norm.length < 2) return;
    if (!byCountryName[country]) byCountryName[country] = {};
    const bucket = byCountryName[country];
    const arr = bucket[norm];
    if (arr) {
      if (!arr.includes(id)) arr.push(id);
    } else {
      bucket[norm] = [id];
    }
  };

  for (const ch of channels) {
    const id = ch.id;
    if (!id || !guideChannelIds.has(id)) continue;
    const country = (ch.country || "").toUpperCase();
    if (!country || country.length !== 2) continue;
    byId[id] = {
      c: country,
      n: ch.name || "",
      ...(ch.alt_names?.length ? { a: ch.alt_names } : {}),
    };
    addName(country, normalizeChannelName(ch.name), id);
    for (const alt of ch.alt_names || []) {
      addName(country, normalizeChannelName(alt), id);
    }
  }

  const payload = {
    v: 1,
    builtAt: new Date().toISOString(),
    guideChannelCount: guideChannelIds.size,
    indexedChannelCount: Object.keys(byId).length,
    byId,
    byCountryName,
  };

  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(payload));
  const mb = (Buffer.byteLength(JSON.stringify(payload)) / (1024 * 1024)).toFixed(2);
  console.log(`Wrote ${OUT} (${mb} MB, ${payload.indexedChannelCount} channels with guides)`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});