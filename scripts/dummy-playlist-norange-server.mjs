#!/usr/bin/env node
/**
 * Serves big.m3u with no Range support (full-file stream only).
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.DUMMY_NORANGE_PORT ?? 3097);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const BIG =
  process.env.BIG_M3U_PATH ??
  path.join(ROOT, "../../cursor/stores/bot/streamly-pr72-perf/big.m3u");

http
  .createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
    if (url.pathname !== "/big.m3u" && url.pathname !== "/playlist.m3u") {
      res.writeHead(404);
      return res.end("not found");
    }
    if (req.headers.range) {
      res.writeHead(200, { "content-type": "audio/x-mpegurl" });
      return fs.createReadStream(BIG).pipe(res);
    }
    res.writeHead(200, { "content-type": "audio/x-mpegurl" });
    fs.createReadStream(BIG).pipe(res);
  })
  .listen(PORT, () => {
    console.log("dummy no-range playlist on", PORT, BIG);
  });