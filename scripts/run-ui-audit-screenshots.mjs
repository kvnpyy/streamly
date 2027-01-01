#!/usr/bin/env node
/**
 * Production UI audit: build, next start, screenshot harness with strict assertions.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const PORT = Number(process.env.UI_AUDIT_PORT ?? 3013);
const origin = `http://127.0.0.1:${PORT}`;

function run(cmd, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(" ")} exited ${code}`));
    });
  });
}

async function freePort(port) {
  try {
    await run("fuser", ["-k", `${port}/tcp`], { SKIP_UI_AUDIT_BUILD: "1" });
  } catch {
    /* port may already be free */
  }
  await new Promise((r) => setTimeout(r, 800));
}

async function waitForOrigin(url, attempts = 60) {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(url, { redirect: "manual" });
      if (r.status > 0 && r.status < 600) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const phase = process.argv.includes("--phase")
    ? process.argv[process.argv.indexOf("--phase") + 1]
    : "after";

  if (!process.env.SKIP_UI_AUDIT_BUILD) {
    await run("npm", ["run", "build"]);
  }

  await freePort(PORT);

  let serverReady = false;
  const server = spawn("npm", ["run", "start"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(PORT) },
  });

  let serverExited = false;
  let serverFailed = false;
  server.stdout?.on("data", (chunk) => {
    const text = String(chunk);
    process.stdout.write(text);
    if (/ready|started server/i.test(text)) serverReady = true;
  });
  server.stderr?.on("data", (chunk) => process.stderr.write(chunk));

  server.on("exit", (code) => {
    serverExited = true;
    if (code !== 0 && code !== null) {
      serverFailed = true;
      console.error(`next start exited ${code}`);
    }
  });

  try {
    for (let i = 0; i < 120 && !serverReady && !serverFailed; i++) {
      await new Promise((r) => setTimeout(r, 250));
    }
    if (serverFailed || serverExited) {
      throw new Error(`next start failed on port ${PORT}`);
    }
    await waitForOrigin(origin);
    const screenshotScript = path.join(__dirname, "ui-audit-screenshots.mjs");
    await run(process.execPath, [screenshotScript, "--phase", phase], {
      P0_TEST_BASE_URL: origin,
    });
  } finally {
    server.kill("SIGTERM");
    await new Promise((r) => setTimeout(r, 400));
    if (!serverExited) server.kill("SIGKILL");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});