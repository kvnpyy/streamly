import "server-only";

import { getDb, pingSqlite } from "@/db";
import {
  iptvProviderAccounts,
  userProviderWatchState,
  users,
} from "@/db/schema";
import { filesystemFreeBytes } from "@/lib/disk-pressure";
import { getRuntimeMetrics } from "@/lib/runtime-metrics";
import { getLiveRemuxAdminSnapshot } from "@/lib/live-copy-remux";
import { getVodTranscodeAdminSnapshot } from "@/lib/vod-transcode";
import { desc, gte, count } from "drizzle-orm";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

function resolveDataDir(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (raw?.startsWith("file:")) {
    const p = raw.slice("file:".length);
    const abs = path.isAbsolute(p)
      ? p
      : path.join(process.cwd(), p);
    return path.dirname(abs);
  }
  return path.join(process.cwd(), "data");
}

function dbFileSizeBytes(): number | null {
  try {
    const raw = process.env.DATABASE_URL?.trim();
    const file =
      raw?.startsWith("file:") ?
        (path.isAbsolute(raw.slice(5)) ?
          raw.slice(5)
        : path.join(process.cwd(), raw.slice(5)))
      : path.join(process.cwd(), "data", "stream.db");
    return fs.statSync(file).size;
  } catch {
    return null;
  }
}

function dirSizeBytes(dir: string): number | null {
  let total = 0;
  try {
    const walk = (d: string) => {
      for (const name of fs.readdirSync(d)) {
        const full = path.join(d, name);
        const st = fs.statSync(full);
        if (st.isDirectory()) walk(full);
        else total += st.size;
      }
    };
    walk(dir);
    return total;
  } catch {
    return null;
  }
}

export async function gatherAdminDashboardStats() {
  const db = getDb();
  const now = Date.now();
  const dayAgo = new Date(now - 24 * 60 * 60_000);
  const weekAgo = new Date(now - 7 * 24 * 60 * 60_000);

  const [totalRow] = await db.select({ n: count() }).from(users);
  const totalUsers = totalRow?.n ?? 0;

  const recentSignups = await db
    .select({
      id: users.id,
      email: users.email,
      createdAt: users.createdAt,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(12);

  const signupProviderCounts = await db
    .select({
      userId: iptvProviderAccounts.userId,
      n: count(),
    })
    .from(iptvProviderAccounts)
    .groupBy(iptvProviderAccounts.userId);

  const providersByUser = new Map(
    signupProviderCounts.map((r) => [r.userId, r.n])
  );

  const [active24] = await db
    .select({ n: count() })
    .from(users)
    .where(gte(users.lastSeenAt, dayAgo));

  const [active7d] = await db
    .select({ n: count() })
    .from(users)
    .where(gte(users.lastSeenAt, weekAgo));

  const [watchActive24] = await db
    .select({ n: count() })
    .from(userProviderWatchState)
    .where(gte(userProviderWatchState.updatedAt, dayAgo));

  const dataDir = resolveDataDir();
  const cacheDir =
    process.env.STREAM_TRANSCODE_DIR?.trim() ||
    path.join(process.cwd(), ".cache", "vod-transcode");

  const runtime = getRuntimeMetrics();
  const load = os.loadavg();

  return {
    users: {
      total: totalUsers,
      activeLast24h: active24?.n ?? 0,
      activeLast7d: active7d?.n ?? 0,
      watchStateActive24h: watchActive24?.n ?? 0,
      recentSignups: recentSignups.map((u) => ({
        id: u.id,
        email: u.email,
        createdAt: u.createdAt.toISOString(),
        emailVerified: u.emailVerifiedAt != null,
        providerAccounts: providersByUser.get(u.id) ?? 0,
      })),
    },
    transcodes: {
      vod: getVodTranscodeAdminSnapshot(),
      liveRemux: getLiveRemuxAdminSnapshot(),
    },
    server: {
      runtime,
      loadAvg: { m1: load[0], m5: load[1], m15: load[2] },
      systemMemory: {
        totalMb: Math.round(os.totalmem() / 1024 / 1024),
        freeMb: Math.round(os.freemem() / 1024 / 1024),
      },
      database: {
        ok: pingSqlite(),
        sizeBytes: dbFileSizeBytes(),
      },
      disk: {
        dataDir,
        dataDirBytes: dirSizeBytes(dataDir),
        cacheDir,
        cacheDirBytes: dirSizeBytes(cacheDir),
        cacheVolumeFreeBytes: await filesystemFreeBytes(cacheDir),
      },
    },
  };
}