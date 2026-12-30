/**
 * Google Analytics 4 — official site only.
 * Set `NEXT_PUBLIC_GA_ID` on production; leave unset on forks/self-host to disable.
 * Optional `NEXT_PUBLIC_GA_ALLOWED_HOSTS` (comma-separated); defaults to iptvwebplayer.org hosts.
 */

const DEFAULT_GA_ALLOWED_HOSTS = "iptvwebplayer.org,www.iptvwebplayer.org";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function gaAllowedHostnames(): string[] {
  const raw = process.env.NEXT_PUBLIC_GA_ALLOWED_HOSTS?.trim();
  const source = raw || DEFAULT_GA_ALLOWED_HOSTS;
  return source
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

export function isGaAllowedHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase();
  if (!normalized) return false;
  return gaAllowedHostnames().includes(normalized);
}

/** GA4 measurement id from env only (no production fallback — forks must not inherit our property). */
export function gaMeasurementId(): string | null {
  const fromGaId = process.env.NEXT_PUBLIC_GA_ID;
  if (fromGaId === "") return null;
  if (fromGaId?.trim()) return fromGaId.trim();

  const legacy = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
  if (legacy === "") return null;
  if (legacy?.trim()) return legacy.trim();

  return null;
}

export type GaEventParams = Record<
  string,
  string | number | boolean | undefined
>;

/** Fire a GA4 event on allowed hostnames only; never throws. */
export function trackEvent(name: string, params?: GaEventParams): void {
  if (typeof window === "undefined") return;
  const id = gaMeasurementId();
  if (!id || !isGaAllowedHostname(window.location.hostname)) return;
  try {
    const clean: Record<string, string | number | boolean> = {};
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined) clean[k] = v;
      }
    }
    window.gtag?.("event", name, clean);
  } catch {
    /* blocked or broken gtag */
  }
}

export function trackPlaylistAdded(type: "xtream" | "m3u"): void {
  trackEvent("playlist_added", { type });
}

export function trackStreamStarted(kind: "live" | "vod" | "series"): void {
  trackEvent("stream_started", { kind });
}

export function trackExpiredCtaClicked(): void {
  trackEvent("expired_cta_clicked");
}