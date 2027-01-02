#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const url = process.argv[2];
if (!url) {
  console.error("usage: m3u-verify-cli.mjs <playlistUrl>");
  process.exit(2);
}

const { verifyPlainM3uPlaylistUrl } = await import(
  new URL("../src/lib/m3u-playlist-ingest.ts", import.meta.url).href
);
const result = await verifyPlainM3uPlaylistUrl(url);
if (!result.ok) {
  console.error(result.error);
  process.exit(1);
}