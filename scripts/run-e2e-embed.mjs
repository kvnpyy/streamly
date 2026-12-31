/**
 * Runs scripts/e2e-embed-playback.mjs with a local media.local embed server and reachable app origin.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

await import("./ensure-e2e-stream-account.mjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

async function probeOrigin(url) {
  try {
    const r = await fetch(url, { redirect: "manual" });
    return r.status > 0 && r.status < 600;
  } catch {
    return false;
  }
}

async function pickOrigin() {
  if (process.env.ORIGIN) return process.env.ORIGIN;
  for (const port of [3100, 3000]) {
    const url = `http://127.0.0.1:${port}`;
    if (await probeOrigin(url)) return url;
  }
  throw new Error(
    "No app origin reachable on :3100 or :3000. Start `npm run dev` (or `next dev -p 3100`) then re-run npm run test:e2e-embed."
  );
}

const embedServer = spawn(process.execPath, [path.join(__dirname, "local-embed-repro-server.mjs")], {
  cwd: root,
  stdio: ["ignore", "pipe", "inherit"],
  env: process.env,
});

let embedReady = false;
embedServer.stdout.on("data", (chunk) => {
  const text = String(chunk);
  process.stdout.write(`[embed-server] ${text}`);
  if (text.includes("http://127.0.0.1")) embedReady = true;
});

await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("embed server startup timeout")), 15_000);
  const iv = setInterval(() => {
    if (embedReady) {
      clearInterval(iv);
      clearTimeout(t);
      resolve();
    }
  }, 50);
  embedServer.on("error", reject);
  embedServer.on("exit", (code) => {
    if (!embedReady) reject(new Error(`embed server exited early: ${code}`));
  });
});

const origin = await pickOrigin();
const embedScheme = process.env.EMBED_SCHEME ?? (origin.startsWith("https") ? "https" : "http");
process.env.EMBED_SCHEME = embedScheme;
await import("./seed-e2e-embed-config.mjs");

const child = spawn(
  process.execPath,
  [path.join(__dirname, "e2e-embed-playback.mjs")],
  {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      STREAMLY_ADMIN_EMAILS:
        process.env.STREAMLY_ADMIN_EMAILS ??
        (process.env.E2E_EMAIL ?? "demo-admin@streamly.test"),
      ORIGIN: origin,
      EMBED_SCHEME: embedScheme,
      OUT_DIR: process.env.OUT_DIR ?? path.join(root, ".tmp", "e2e-embed-shots"),
    },
  }
);

const killEmbed = () => {
  if (!embedServer.killed) embedServer.kill("SIGTERM");
};

child.on("exit", (code) => {
  killEmbed();
  process.exit(code ?? 1);
});
process.on("SIGINT", () => {
  child.kill("SIGINT");
  killEmbed();
});