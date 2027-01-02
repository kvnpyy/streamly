export function redactProviderUrlToHost(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return "[invalid-url]";
  }
}

export function logVideoProviderHealth(entry: Record<string, unknown>): void {
  const safe: Record<string, unknown> = { event: "video_provider_health" };
  for (const [k, v] of Object.entries(entry)) {
    if (k === "url" && typeof v === "string") {
      safe.checkUrlHost = redactProviderUrlToHost(v);
    } else if (k === "template") {
      safe[k] = "[template]";
    } else {
      safe[k] = v;
    }
  }
  console.info(JSON.stringify(safe));
}