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

function parseCookieHeader(raw) {
  const out = {};
  for (const part of (raw ?? "").split(";")) {
    const t = part.trim();
    if (!t) continue;
    const i = t.indexOf("=");
    if (i <= 0) continue;
    out[t.slice(0, i).trim()] = t.slice(i + 1).trim();
  }
  return out;
}

function embedHtml(pathname, opts = {}) {
  const gated = opts.gated === true;
  const gateOk = opts.gateOk === true;
  const withProgress = opts.withProgress !== false;
  const progress =
    withProgress && (!gated || gateOk)
      ? `<script>(function(){var t=0;setInterval(function(){try{t+=1;parent.postMessage({type:"streamly:progress",currentTime:t},location.origin);}catch(e){}},400);})();</script>`
      : "";
  const popupProbe = `<script>try{window.open("about:blank","_blank");}catch(e){}</script>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>embed</title>
<style>html,body{margin:0;height:100%;background:#000;color:#fff;display:grid;place-items:center;font-family:system-ui}</style>
${progress}
${popupProbe}
</head><body><div id="embed-marker">LOCAL EMBED PLAYER ${pathname}${gated && !gateOk ? " (awaiting cookie)" : ""}</div></body></html>`;
}

function handler(req, res) {
  const pathname = new URL(req.url ?? "/", "http://media.local").pathname;
  if (pathname.startsWith("/embed/gated-js/")) {
    const cookies = parseCookieHeader(req.headers.cookie);
    const gateOk = cookies.gate === "1";
    if (!gateOk) {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>gated-js</title></head><body><script>document.cookie="gate=1; path=/";location.reload();</script></body></html>`
      );
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(embedHtml(pathname, { gated: true, gateOk: true }));
    return;
  }
  if (pathname.startsWith("/embed/gated/")) {
    const cookies = parseCookieHeader(req.headers.cookie);
    const gateOk = cookies.gate === "1";
    if (!gateOk) {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Set-Cookie": "gate=1; Path=/; HttpOnly; SameSite=Lax",
      });
      res.end(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>gated</title></head><body><script>location.reload();</script></body></html>`
      );
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(embedHtml(pathname, { gated: true, gateOk: true }));
    return;
  }
  if (pathname.startsWith("/embed/asset-html/")) {
    res.writeHead(403, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end("<html><body>403 asset</body></html>");
    return;
  }
  if (pathname.startsWith("/embed/cf-challenge/")) {
    const sfd = (req.headers["sec-fetch-dest"] || "").toLowerCase();
    const browserLike =
      sfd === "iframe" ||
      sfd === "document" ||
      sfd === "nested-navigate" ||
      Boolean(req.headers["upgrade-insecure-requests"]);
    if (!browserLike) {
      res.writeHead(403, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        "<html><head><title>403 Forbidden</title></head><body><h1>403 Forbidden</h1><center>nginx/1.28.3 (Ubuntu)</center></body></html>"
      );
      return;
    }
    const cookies = parseCookieHeader(req.headers.cookie);
    if (cookies.cf_ok !== "1") {
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Checking</title></head><body><script>document.cookie="cf_ok=1; path=/";setTimeout(function(){location.reload();},400);</script><p>Checking your browser…</p></body></html>`
      );
      return;
    }
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(embedHtml(pathname, { gated: true, gateOk: true }));
    return;
  }
  if (pathname.startsWith("/embed/stall/")) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    res.end(embedHtml(pathname, { withProgress: false }));
    return;
  }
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