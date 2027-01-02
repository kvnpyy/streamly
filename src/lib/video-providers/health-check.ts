import "server-only";

import {
  fillProviderUrlTemplate,
  pickProviderTemplate,
} from "@/lib/video-providers/template";
import { logVideoProviderHealth } from "@/lib/video-providers/redact";
import { readVideoProvidersSiteOptions } from "@/lib/video-providers/settings";
import {
  HealthFetchBlockedError,
  healthCheckFetch,
} from "@/lib/video-providers/ssrf";
import {
  recordProviderHealthCheckResult,
  listVideoProviders,
} from "@/lib/video-providers/store";
import type { VideoProviderRow } from "@/lib/video-providers/types";

export const HEALTH_CHECK_USER_AGENT = "Streamly-ProviderHealth/1.0 (+https://streamly.app)";

export const HEALTH_CHECK_PARALLELISM = 6;

type FetchFn = (
  url: string,
  init: RequestInit & { timeoutMs?: number }
) => Promise<Response>;

export async function probeProviderUrl(
  url: string,
  allowlistHosts: string[],
  fetchFn?: FetchFn
): Promise<{ ok: boolean; latencyMs: number; status?: number; blocked?: boolean }> {
  const started = performance.now();
  const headers = {
    "User-Agent": HEALTH_CHECK_USER_AGENT,
  };
  const doFetch =
    fetchFn ??
    ((target: string, init: RequestInit & { timeoutMs?: number }) =>
      healthCheckFetch(target, init, allowlistHosts));

  try {
    let res = await doFetch(url, { method: "HEAD", headers, timeoutMs: 8_000 });
    if (res.status === 405 || res.status === 501) {
      res = await doFetch(url, {
        method: "GET",
        headers: { ...headers, Range: "bytes=0-0" },
        timeoutMs: 8_000,
      });
    }
    const latencyMs = Math.max(0, Math.round(performance.now() - started));
    const ok = res.ok || (res.status >= 200 && res.status < 400);
    return { ok, latencyMs, status: res.status };
  } catch (e) {
    const latencyMs = Math.max(0, Math.round(performance.now() - started));
    if (e instanceof HealthFetchBlockedError) {
      return { ok: false, latencyMs, blocked: true };
    }
    return { ok: false, latencyMs };
  }
}

export function healthCheckUrlForProvider(provider: VideoProviderRow): string | null {
  const template = pickProviderTemplate(
    provider.baseUrlTemplate,
    provider.tvUrlTemplate,
    "movie"
  );
  return fillProviderUrlTemplate(template, {
    mediaId: provider.healthCheckMediaId,
    tmdbId: provider.healthCheckMediaId,
    imdbId: "tt0137523",
    season: 1,
    episode: 1,
  });
}

export async function runHealthCheckForProvider(
  provider: VideoProviderRow,
  allowlistHosts?: string[]
): Promise<{ providerId: string; ok: boolean; latencyMs: number }> {
  const opts = await readVideoProvidersSiteOptions();
  const allowlist = allowlistHosts ?? opts.httpAllowlistHosts;
  const url = healthCheckUrlForProvider(provider);
  if (!url) {
    await recordProviderHealthCheckResult({
      providerId: provider.id,
      ok: false,
      latencyMs: 0,
    });
    logVideoProviderHealth({
      providerId: provider.id,
      ok: false,
      reason: "template_fill_failed",
    });
    return { providerId: provider.id, ok: false, latencyMs: 0 };
  }
  const result = await probeProviderUrl(url, allowlist);
  await recordProviderHealthCheckResult({
    providerId: provider.id,
    ok: result.ok,
    latencyMs: result.latencyMs,
  });
  logVideoProviderHealth({
    providerId: provider.id,
    ok: result.ok,
    latencyMs: result.latencyMs,
    status: result.status,
    url,
    blocked: result.blocked,
  });
  return { providerId: provider.id, ok: result.ok, latencyMs: result.latencyMs };
}

export async function runAllProviderHealthChecks(
  parallelism = HEALTH_CHECK_PARALLELISM
): Promise<{ checked: number; up: number }> {
  const providers = (await listVideoProviders()).filter((p) => p.isActive);
  let up = 0;
  let checked = 0;
  let index = 0;

  async function worker() {
    while (index < providers.length) {
      const i = index++;
      const provider = providers[i]!;
      const result = await runHealthCheckForProvider(provider);
      checked += 1;
      if (result.ok) up += 1;
    }
  }

  const workers = Array.from(
    { length: Math.min(parallelism, providers.length || 1) },
    () => worker()
  );
  await Promise.all(workers);
  return { checked, up };
}