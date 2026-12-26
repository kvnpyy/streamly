import { canonicalAppOrigins } from "@/lib/canonical-app-origins";

function originFromReferer(referer: string): string | null {
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export type SameOriginMutationResult = { ok: true } | { ok: false; reason: string };

/**
 * State-changing browser requests must come from a trusted app origin.
 * Server-to-server calls without Origin/Referer are rejected in production.
 */
export function assertSameOriginMutation(req: {
  method: string;
  headers: { get(name: string): string | null };
}): SameOriginMutationResult {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  const allowed = canonicalAppOrigins();
  const origin = req.headers.get("origin")?.trim();
  const referer = req.headers.get("referer")?.trim();

  if (process.env.NODE_ENV === "test") {
    return { ok: true };
  }

  if (allowed.length === 0 && process.env.NODE_ENV !== "production") {
    return { ok: true };
  }

  const candidate = origin || (referer ? originFromReferer(referer) : null);
  if (!candidate) {
    return { ok: false, reason: "missing_origin" };
  }

  if (!allowed.some((a) => a === candidate)) {
    return { ok: false, reason: "origin_mismatch" };
  }

  return { ok: true };
}