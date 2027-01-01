/**
 * Minimal stand-in for media.local embed pages used by scripts/e2e-embed-playback.mjs.
 * Serves /embed/movie/* and /embed/tv/* with #embed-marker the test asserts on.
 */
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const certDir = path.join(__dirname, "..", "node_modules", "local-ssl-proxy", "resources");

function embedHtml(pathname) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>embed</title>
<style>html,body{margin:0;height:100%;background:#000;color:#fff;display:grid;place-items:center;font-family:system-ui}</style>
</head><body><div id="embed-marker">LOCAL EMBED PLAYER ${pathname}</div></body></html>`;
}

function handler(req, res) {
  const pathname = new URL(req.url ?? "/", "http://media.local").pathname;
  if (pathname.startsWith("/embed/movie/") || pathname.startsWith("/embed/tv/")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(embedHtml(pathname));
    return;
  }
  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("not found");
}

const httpPort = Number(process.env.EMBED_HTTP_PORT || 8080);
const httpsPort = Number(process.env.EMBED_HTTPS_PORT || 8443);

const httpServer = http.createServer(handler);
await new Promise((resolve, reject) => {
  httpServer.listen(httpPort, "127.0.0.1", (err) => (err ? reject(err) : resolve()));
});

let httpsServer = null;
try {
  const key = fs.readFileSync(path.join(certDir, "localhost-key.pem"));
  const cert = fs.readFileSync(path.join(certDir, "localhost.pem"));
  httpsServer = https.createServer({ key, cert }, handler);
  await new Promise((resolve, reject) => {
    httpsServer.listen(httpsPort, "127.0.0.1", (err) => (err ? reject(err) : resolve()));
  });
} catch (e) {
  console.warn("[local-embed-repro-server] HTTPS disabled:", e instanceof Error ? e.message : e);
}

console.log(
  JSON.stringify({
    http: `http://127.0.0.1:${httpPort}`,
    https: httpsServer ? `https://127.0.0.1:${httpsPort}` : null,
  })
);

function shutdown() {
  httpServer.close();
  httpsServer?.close();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);