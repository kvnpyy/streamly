type CookieValue = { value: string; httpOnly: boolean };

type JarEntry = {
  cookies: Map<string, CookieValue>;
  expiresAt: number;
  lastAccess: number;
};

const jars = new Map<string, JarEntry>();

const MAX_JARS = 5_000;
const MAX_COOKIES_PER_JAR = 64;
const MAX_NAME_LEN = 128;
const MAX_VALUE_LEN = 2_048;
const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000;

export function clearEmbedProxyCookieJars(): void {
  jars.clear();
}

function pruneIfNeeded(nowMs: number): void {
  for (const [key, entry] of jars) {
    if (entry.expiresAt <= nowMs) jars.delete(key);
  }
  if (jars.size <= MAX_JARS) return;
  const sorted = [...jars.entries()].sort((a, b) => a[1].lastAccess - b[1].lastAccess);
  const drop = jars.size - MAX_JARS;
  for (let i = 0; i < drop; i++) {
    jars.delete(sorted[i]![0]);
  }
}

function touchEntry(token: string, nowMs: number, ttlMs = DEFAULT_TTL_MS): JarEntry {
  let entry = jars.get(token);
  if (!entry || entry.expiresAt <= nowMs) {
    entry = { cookies: new Map(), expiresAt: nowMs + ttlMs, lastAccess: nowMs };
    jars.set(token, entry);
  } else {
    entry.lastAccess = nowMs;
  }
  pruneIfNeeded(nowMs);
  return entry;
}

export function parseSetCookiePair(
  header: string
): { name: string; value: string; remove: boolean; httpOnly: boolean } | null {
  const first = header.split(";")[0]?.trim();
  if (!first) return null;
  const eq = first.indexOf("=");
  if (eq <= 0) return null;
  const name = first.slice(0, eq).trim();
  const value = first.slice(eq + 1).trim();
  if (!name || name.length > MAX_NAME_LEN) return null;
  const remove =
    /;\s*max-age=\s*0\b/i.test(header) ||
    /;\s*expires=[^;]*,\s*\d{1,2}\s+\w{3}\s+197\d/i.test(header);
  const httpOnly = /;\s*HttpOnly\b/i.test(header);
  return { name, value: value.slice(0, MAX_VALUE_LEN), remove, httpOnly };
}

export function absorbUpstreamSetCookies(
  token: string,
  setCookies: string[],
  nowMs: number = Date.now()
): void {
  if (!token || setCookies.length === 0) return;
  const entry = touchEntry(token, nowMs);
  for (const raw of setCookies) {
    const parsed = parseSetCookiePair(raw);
    if (!parsed) continue;
    if (parsed.remove) entry.cookies.delete(parsed.name);
    else entry.cookies.set(parsed.name, { value: parsed.value, httpOnly: parsed.httpOnly });
  }
  while (entry.cookies.size > MAX_COOKIES_PER_JAR) {
    const first = entry.cookies.keys().next().value;
    if (first === undefined) break;
    entry.cookies.delete(first);
  }
}

function parseClientCookieString(raw: string): Array<{ name: string; value: string }> {
  const out: Array<{ name: string; value: string }> = [];
  for (const part of raw.split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const name = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim();
    if (!name || name.length > MAX_NAME_LEN) continue;
    out.push({ name, value: value.slice(0, MAX_VALUE_LEN) });
  }
  return out;
}

export function mergeJarFromClientCookieString(
  token: string,
  cookieString: string,
  nowMs: number = Date.now()
): void {
  const trimmed = cookieString.trim();
  if (!token || !trimmed) return;
  const entry = touchEntry(token, nowMs);
  for (const { name, value } of parseClientCookieString(trimmed)) {
    if (!value) entry.cookies.delete(name);
    else entry.cookies.set(name, { value, httpOnly: false });
  }
  while (entry.cookies.size > MAX_COOKIES_PER_JAR) {
    const first = entry.cookies.keys().next().value;
    if (first === undefined) break;
    entry.cookies.delete(first);
  }
}

export function getEmbedProxyJarCookieHeader(
  token: string,
  nowMs: number = Date.now()
): string {
  const entry = jars.get(token);
  if (!entry || entry.expiresAt <= nowMs) {
    if (entry) jars.delete(token);
    return "";
  }
  entry.lastAccess = nowMs;
  const parts: string[] = [];
  for (const [name, stored] of entry.cookies) {
    parts.push(`${name}=${stored.value}`);
  }
  return parts.join("; ");
}

export function getEmbedProxyJarClientVisibleCookies(
  token: string,
  nowMs: number = Date.now()
): Record<string, string> {
  const entry = jars.get(token);
  if (!entry || entry.expiresAt <= nowMs) {
    if (entry) jars.delete(token);
    return {};
  }
  entry.lastAccess = nowMs;
  const out: Record<string, string> = {};
  for (const [name, stored] of entry.cookies) {
    if (!stored.httpOnly) out[name] = stored.value;
  }
  return out;
}