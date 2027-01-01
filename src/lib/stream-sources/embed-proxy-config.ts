/**
 * Same-site embed proxy host (e.g. embed.iptvwebplayer.org) — server/runtime only.
 */

export const EMBED_PROXY_BASE_PATH = "/api/sources/embed-proxy";

function parseOrigin(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/** Dedicated embed proxy origin; unset => same-origin relative paths. */
export function embedProxyOrigin(): string | null {
  return parseOrigin(process.env.EMBED_PROXY_ORIGIN);
}

export function embedProxyHostname(): string | null {
  const origin = embedProxyOrigin();
  if (!origin) return null;
  try {
    return new URL(origin).hostname;
  } catch {
    return null;
  }
}

export function isEmbedProxyRequestHost(hostHeader: string | null): boolean {
  const expected = embedProxyHostname();
  if (!expected) return false;
  const host = (hostHeader ?? "").split(":")[0].toLowerCase();
  return host === expected.toLowerCase();
}

/** Origins allowed to frame the embed proxy host (parent Streamly app). */
export function streamlyFrameAncestorOrigins(): string[] {
  const origins = new Set<string>();
  for (const key of [
    process.env.STREAMLY_PUBLIC_ORIGIN,
    process.env.NEXTAUTH_URL,
    process.env.AUTH_URL,
  ]) {
    const o = parseOrigin(key ?? undefined);
    if (o) origins.add(o);
  }
  if (process.env.NODE_ENV === "development") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return [...origins];
}

export function embedProxyFrameAncestorsCsp(): string {
  const ancestors = streamlyFrameAncestorOrigins();
  const list = ancestors.length > 0 ? ancestors.join(" ") : "'none'";
  return `frame-ancestors ${list}`;
}

export function buildEmbedProxyPublicUrl(
  token: string,
  embedUrl: string
): string | null {
  const match = embedUrl.match(/^https?:\/\/[^/?#]+([^#]*)/i);
  if (!match) return null;
  const pathAndQuery = match[1] || "/";
  const normalized = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  const path = `${EMBED_PROXY_BASE_PATH}/${token}${normalized}`;
  const origin = embedProxyOrigin();
  return origin ? `${origin}${path}` : path;
}