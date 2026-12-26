/**
 * Per-IP rate limit for `/api/admin/*` mutations (single Node instance).
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function clearAdminRateLimitBuckets(): void {
  buckets.clear();
}

export type AdminRateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSec: number };

export function limitAdminMutation(
  ip: string,
  nowMs: number = Date.now()
): AdminRateLimitResult {
  if (process.env.ADMIN_RATE_LIMIT_DISABLED === "1") {
    return { ok: true };
  }

  const windowMs = Math.max(
    60_000,
    Number.parseInt(process.env.ADMIN_RATE_WINDOW_MS || "300000", 10) || 300_000
  );
  const maxRequests = Math.max(
    1,
    Number.parseInt(process.env.ADMIN_RATE_MAX_PER_WINDOW || "40", 10) || 40
  );

  const key = `admin:${ip}`;
  let b = buckets.get(key);
  if (!b || b.resetAt <= nowMs) {
    b = { count: 0, resetAt: nowMs + windowMs };
    buckets.set(key, b);
  }

  if (b.count >= maxRequests) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((b.resetAt - nowMs) / 1000)),
    };
  }

  b.count += 1;
  return { ok: true };
}