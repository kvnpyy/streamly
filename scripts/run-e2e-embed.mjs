/**
 * Runs scripts/e2e-embed-playback.mjs with a local media.local embed server and reachable app origin.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

await import("./ensure-e2e-stream-account.mjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const adminEmail =
  process.env.STREAMLY_ADMIN_EMAILS ??
  (process.env.E2E_EMAIL ?? "demo-admin@streamly.test");

async function probeOrigin(url) {
  try {
    const r = await fetch(url, { redirect: "manual" });
    return r.status > 0 && r.status < 600;
  } catch {
    return false;
  }
}

function run(cmd, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))
    );
  });
}

async function waitForOrigin(url, attempts = 80) {
  for (let i = 0; i < attempts; i++) {
    if (await probeOrigin(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function startAppOrigin() {
  if (process.env.ORIGIN) {
    return { origin: process.env.ORIGIN, appServer: null };
  }
  if (process.env.E2E_USE_DEV_ORIGIN === "1") {
    for (const port of [3100, 3000]) {
      const url = `http://127.0.0.1:${port}`;
      if (await probeOrigin(url)) return { origin: url, appServer: null };
    }
    throw new Error(
      "No app origin reachable on :3100 or :3000. Start `npm run dev` or unset E2E_USE_DEV_ORIGIN."
    );
  }

  const port = Number(process.env.E2E_PORT ?? 3040);
  const origin = `http://127.0.0.1:${port}`;
  if (!(await probeOrigin(origin))) {
    if (!process.env.SKIP_E2E_BUILD) {
      await run("npm", ["run", "build"]);
    }
    const appServer = spawn("npm", ["run", "start"], {
      cwd: root,
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        PORT: String(port),
        STREAMLY_ADMIN_EMAILS: adminEmail,
        NEXT_PUBLIC_SITE_URL: origin,
        AUTH_URL: origin,
        NEXTAUTH_URL: origin,
      },
    });
    let ready = false;
    appServer.stdout?.on("data", (chunk) => {
      if (/ready|started server/i.test(String(chunk))) ready = true;
    });
    for (let i = 0; i < 120 && !ready; i++) {
      await new Promise((r) => setTimeout(r, 250));
    }
    await waitForOrigin(origin);
    return { origin, appServer };
  }
  return { origin, appServer: null };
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

const { origin, appServer } = await startAppOrigin();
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
      STREAMLY_ADMIN_EMAILS: adminEmail,
      ORIGIN: origin,
      EMBED_SCHEME: embedScheme,
      OUT_DIR: process.env.OUT_DIR ?? path.join(root, ".tmp", "e2e-embed-shots"),
    },
  }
);

const killAll = () => {
  if (!embedServer.killed) embedServer.kill("SIGTERM");
  if (appServer && !appServer.killed) appServer.kill("SIGTERM");
};

child.on("exit", (code) => {
  killAll();
  process.exit(code ?? 1);
});
process.on("SIGINT", () => {
  child.kill("SIGINT");
  killAll();
});