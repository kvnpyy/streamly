/**
 * One-time TV linking PINs (SQLite-backed). Survives restarts and works across
 * multiple Node processes when they share the same DATABASE_URL file.
 *
 * Payload may include a Stream user id so redeem can mint a NextAuth session
 * (Continue Watching / favorites sync) in addition to the Xtream cookie.
 */

import { getDb } from "@/db";
import { tvPairCodes, tvPairRedeemBuckets } from "@/db/schema";
import {
  decodeEncryptedJson,
  decodeSessionCookiePayload,
  encodeEncryptedJson,
  parseCredentialsFromSessionJson,
} from "@/lib/auth-session-cookie";
import {
  type IptvPlaylistCredentials,
  normalizeIptvPlaylistCredentials,
} from "@/lib/iptv-provider-creds";
import { randomInt } from "node:crypto";
import { asc, count, eq, lt } from "drizzle-orm";

export type PairPayload = {
  creds: IptvPlaylistCredentials;
  /** Present when the issuer was signed into a Streamly account. */
  streamUserId?: string;
};

/** Default 10 minutes */
export const PAIR_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 400;

const REDEEM_WINDOW_MS = 15 * 60 * 1000;
const REDEEM_MAX_PER_WINDOW = 24;

function trimCreds(creds: IptvPlaylistCredentials): IptvPlaylistCredentials {
  const normalized = normalizeIptvPlaylistCredentials(creds);
  if (!normalized) {
    throw new Error("invalid pair creds");
  }
  return normalized;
}

export function encodePairPayload(payload: PairPayload): string {
  const body: PairPayload = {
    creds: trimCreds(payload.creds),
  };
  if (payload.streamUserId?.trim()) {
    body.streamUserId = payload.streamUserId.trim();
  }
  return encodeEncryptedJson(body);
}

export function decodePairPayload(raw: string): PairPayload | null {
  if (!raw || raw.length < 4) return null;

  const parsed = decodeEncryptedJson(raw);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const creds = parseCredentialsFromSessionJson(JSON.stringify(parsed));
    if (!creds) return null;
    const streamUserId =
      typeof (parsed as { streamUserId?: unknown }).streamUserId === "string"
        ? (parsed as { streamUserId: string }).streamUserId.trim()
        : undefined;
    return {
      creds,
      streamUserId: streamUserId || undefined,
    };
  }

  // Legacy: plain session-cookie style blob without JSON object wrapper path
  const legacyCreds = decodeSessionCookiePayload(raw);
  if (!legacyCreds) return null;
  return { creds: legacyCreds };
}

async function sweepExpiredPins(): Promise<void> {
  const db = getDb();
  const now = new Date();
  await db.delete(tvPairCodes).where(lt(tvPairCodes.expiresAt, now));

  const row = await db.select({ total: count() }).from(tvPairCodes).get();
  const total = row?.total ?? 0;
  if (total <= MAX_ENTRIES) return;

  const trim = total - MAX_ENTRIES + 50;
  const oldest = await db
    .select({ pin: tvPairCodes.pin })
    .from(tvPairCodes)
    .orderBy(asc(tvPairCodes.expiresAt))
    .limit(trim)
    .all();
  for (const { pin } of oldest) {
    await db.delete(tvPairCodes).where(eq(tvPairCodes.pin, pin));
  }
}

export type IssuePairCodeOptions = {
  ttlMs?: number;
  streamUserId?: string | null;
};

/** Returns a 6-digit PIN string. */
export async function issuePairCode(
  creds: IptvPlaylistCredentials,
  ttlOrOpts: number | IssuePairCodeOptions = PAIR_TTL_MS
): Promise<string> {
  const opts: IssuePairCodeOptions =
    typeof ttlOrOpts === "number" ? { ttlMs: ttlOrOpts } : ttlOrOpts;
  const ttlMs = opts.ttlMs ?? PAIR_TTL_MS;

  await sweepExpiredPins();
  const db = getDb();
  const expiresAt = new Date(Date.now() + ttlMs);
  const payload = encodePairPayload({
    creds: trimCreds(creds),
    streamUserId: opts.streamUserId ?? undefined,
  });
  const createdAt = new Date();

  let pin: string;
  let guard = 0;
  do {
    pin = String(randomInt(100_000, 1_000_000));
    guard++;
    if (guard > 30) {
      await sweepExpiredPins();
      guard = 0;
    }
  } while (
    await db.select().from(tvPairCodes).where(eq(tvPairCodes.pin, pin)).get()
  );

  await db.insert(tvPairCodes).values({ pin, payload, expiresAt, createdAt });
  return pin;
}

export async function redeemPairCode(
  pinRaw: string
): Promise<PairPayload | null> {
  await sweepExpiredPins();
  const pin = pinRaw.replace(/\D/g, "").slice(0, 6);
  if (pin.length !== 6) return null;

  const db = getDb();
  const entry = await db
    .select()
    .from(tvPairCodes)
    .where(eq(tvPairCodes.pin, pin))
    .get();
  if (!entry || entry.expiresAt.getTime() <= Date.now()) {
    if (entry) await db.delete(tvPairCodes).where(eq(tvPairCodes.pin, pin));
    return null;
  }

  await db.delete(tvPairCodes).where(eq(tvPairCodes.pin, pin));
  return decodePairPayload(entry.payload);
}

export async function pairingRedeemAllowed(ip: string): Promise<boolean> {
  const now = Date.now();
  const db = getDb();
  const bucket = await db
    .select()
    .from(tvPairRedeemBuckets)
    .where(eq(tvPairRedeemBuckets.ip, ip))
    .get();

  if (!bucket || bucket.resetAt.getTime() <= now) {
    await db
      .insert(tvPairRedeemBuckets)
      .values({
        ip,
        count: 1,
        resetAt: new Date(now + REDEEM_WINDOW_MS),
      })
      .onConflictDoUpdate({
        target: tvPairRedeemBuckets.ip,
        set: {
          count: 1,
          resetAt: new Date(now + REDEEM_WINDOW_MS),
        },
      });
    return true;
  }

  if (bucket.count >= REDEEM_MAX_PER_WINDOW) return false;

  await db
    .update(tvPairRedeemBuckets)
    .set({ count: bucket.count + 1 })
    .where(eq(tvPairRedeemBuckets.ip, ip));
  return true;
}

/** @internal Vitest only — clears redeem rate-limit buckets. */
export async function __clearPairingRedeemBucketsForTests(): Promise<void> {
  await getDb().delete(tvPairRedeemBuckets);
}
