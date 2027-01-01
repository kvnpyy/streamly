export function embedOriginFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url.replaceAll("{autoplay}", "1").replaceAll("{muted}", "0"));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function isTrustedEmbedMessage(
  event: { origin: string; source: unknown },
  embedOrigin: string | null,
  frameWindow: unknown
): boolean {
  if (!embedOrigin || !frameWindow) return false;
  return event.origin === embedOrigin && event.source === frameWindow;
}

function kindFromName(name: string): "error" | "ended" | null {
  const value = name.trim().toLowerCase();
  if (value === "error" || value.endsWith(":error")) return "error";
  if (value === "ended" || value.endsWith(":ended")) return "ended";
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
