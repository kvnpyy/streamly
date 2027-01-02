import "server-only";

import { isIP } from "node:net";
import { lookup as defaultDnsLookup } from "node:dns/promises";
import { mergeHttpAllowlistHosts } from "@/lib/video-providers/http-policy";

export const HEALTH_CHECK_MAX_REDIRECTS = 3;

export type DnsLookupFn = (
  hostname: string,
  options: { all: true; verbatim: true }
) => Promise<Array<{ address: string }>>;

let dnsLookupImpl: DnsLookupFn = defaultDnsLookup;

/** @internal tests only */
export function __setDnsLookupForTests(fn: DnsLookupFn | null): void {
  dnsLookupImpl = fn ?? defaultDnsLookup;
}

function normalizeHostname(hostname: string): string {
  let host = hostname.trim().toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) {
    host = host.slice(1, -1);
  }
  return host;
}

export function isBlockedResolvedIp(ip: string): boolean {
  const type = isIP(ip);
  if (type === 0) return true;

  if (type === 4) {
    const p = ip.split(".").map(Number);
    if (p.length !== 4) return true;
    const [a, b] = p;
    if (a === 127) return true;
    if (a === 10) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }

  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe80:")) return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  return false;
}

export function hostnameAllowlisted(
  hostname: string,
  allowlistHosts: string[] | undefined
): boolean {
  const allowlist = mergeHttpAllowlistHosts(allowlistHosts);
  return allowlist.has(normalizeHostname(hostname));
}

export async function assertHealthFetchTargetAllowed(
  url: URL,
  allowlistHosts: string[] | undefined
): Promise<void> {
  const host = normalizeHostname(url.hostname);
  if (!host) throw new HealthFetchBlockedError("invalid_host");

  if (hostnameAllowlisted(host, allowlistHosts)) {
    return;
  }

  if (isIP(host)) {
    if (isBlockedResolvedIp(host)) {
      throw new HealthFetchBlockedError("blocked_ip");
    }
    return;
  }

  let records: { address: string }[];
  try {
    records = await dnsLookupImpl(host, { all: true, verbatim: true });
  } catch {
    throw new HealthFetchBlockedError("dns_failed");
  }
  if (!records.length) throw new HealthFetchBlockedError("dns_empty");
  for (const rec of records) {
    if (isBlockedResolvedIp(rec.address)) {
      throw new HealthFetchBlockedError("blocked_dns");
    }
  }
}

export class HealthFetchBlockedError extends Error {
  constructor(code: string) {
    super(code);
    this.name = "HealthFetchBlockedError";
  }
}

export async function healthCheckFetch(
  initialUrl: string,
  init: RequestInit & { timeoutMs?: number },
  allowlistHosts: string[] | undefined
): Promise<Response> {
  let current = new URL(initialUrl);
  for (let hop = 0; hop <= HEALTH_CHECK_MAX_REDIRECTS; hop++) {
    await assertHealthFetchTargetAllowed(current, allowlistHosts);
    const res = await timedFetch(current.href, {
      ...init,
      redirect: "manual",
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location || hop >= HEALTH_CHECK_MAX_REDIRECTS) {
        return res;
      }
      current = new URL(location, current);
      continue;
    }
    return res;
  }
  throw new HealthFetchBlockedError("redirect_loop");
}

async function timedFetch(
  url: string,
  init: RequestInit & { timeoutMs?: number }
): Promise<Response> {
  const ms = init.timeoutMs ?? 8_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const { timeoutMs: _ignored, signal, ...rest } = init;
  try {
    return await fetch(url, {
      ...rest,
      signal: signal ?? controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}