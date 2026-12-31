const REDACTED = "[redacted-source]";

const URL_LIKE =
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s"'`)\]}]+|\/\/[^\s"'`)\]}]+|\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?(?:\/[^\s"'`)\]}]*)?|\[[0-9a-f:]+\](?::\d+)?|\{base\}[^\s"'`)\]}]*|(?:^|\s)\/[a-z0-9_{][^\s"'`)\]}]*/gi;

const TEMPLATE_TOKEN = /\{(?:tmdbId|imdbId|season|episode|base|type|id)\}/gi;

const HOST_LIKE = /\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/[^\s"'`)\]}]*)?/gi;

export function redactSourceUrl(value: string): string {
  return value
    .replace(URL_LIKE, (m) => (m.startsWith(" ") ? " " + REDACTED : REDACTED))
    .replace(TEMPLATE_TOKEN, REDACTED)
    .replace(HOST_LIKE, REDACTED);
}

export function redactSource(value: unknown): unknown {
  if (typeof value === "string") return redactSourceUrl(value);
  if (Array.isArray(value)) return value.map(redactSource);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = redactSource(v);
    }
    return out;
  }
  return value;
}

export type SourceResolveLog = {
  userId: string | null;
  sourceId: string | null;
  outcome: "resolved" | "skipped" | "failed" | "iptv_fallback" | "unavailable";
  reason?: string;
};

export function logSourceResolve(entry: SourceResolveLog): void {
  const safe = redactSource({ event: "stream_source_resolve", ...entry });
  console.info(JSON.stringify(safe));
}
