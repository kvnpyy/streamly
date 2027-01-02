export function embedOriginFromUrl(url: string, baseOrigin?: string): string | null {
  try {
    const cleaned = url.replaceAll("{autoplay}", "1").replaceAll("{muted}", "0");
    const parsed = baseOrigin ? new URL(cleaned, baseOrigin) : new URL(cleaned);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export const EMBED_CHALLENGED_MESSAGE_TYPE = "streamly:embed-challenged";

export function isTrustedEmbedMessage(
  event: { origin: string; source: unknown },
  embedOrigin: string | null,
  frameWindow: unknown
): boolean {
  if (!embedOrigin || !frameWindow) return false;
  return event.origin === embedOrigin && event.source === frameWindow;
}

export function parseEmbedChallengedMessage(
  data: unknown
): { sourceId: string } | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (record.type !== EMBED_CHALLENGED_MESSAGE_TYPE) return null;
  const sourceId = record.sourceId;
  if (typeof sourceId !== "string" || !sourceId || sourceId.length > 128) {
    return null;
  }
  if (/[\u0000-\u001f\u007f\u2028\u2029]/.test(sourceId)) return null;
  return { sourceId };
}

function kindFromName(name: string): "error" | "ended" | null {
  const value = name.trim().toLowerCase();
  if (value === "error" || value.endsWith(":error")) return "error";
  if (value === "ended" || value.endsWith(":ended")) return "ended";
  return null;
}

export function embedPlaybackProgressSec(data: unknown): number | null {
  if (typeof data !== "object" || !data) return null;
  const record = data as Record<string, unknown>;
  for (const key of [
    "currentTime",
    "time",
    "position",
    "progress",
    "seconds",
  ]) {
    const v = record[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
    if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) {
      return Math.max(0, Number(v));
    }
  }
  const nested = record.data;
  if (typeof nested === "object" && nested) {
    return embedPlaybackProgressSec(nested);
  }
  return null;
}

export function embedMessageKind(data: unknown): "error" | "ended" | null {
  if (typeof data === "string") return kindFromName(data);
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  for (const key of ["type", "event", "name"]) {
    const value = record[key];
    if (typeof value === "string") {
      const kind = kindFromName(value);
      if (kind) return kind;
    }
  }
  return null;
}
