/** Strict https-only URLs for admin-configured outbound links (no embedded creds). */
export function parseHttpsUrlOnly(raw: string): string | null {
  const url = raw.trim();
  if (!url) return null;
  if (/[\u0000-\u001f\u007f]/.test(url)) return null;
  if (/^\s*javascript:/i.test(url) || /^\s*data:/i.test(url) || /^\s*blob:/i.test(url)) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.trim();
  if (!host || host.includes("@")) return null;
  const serialized = parsed.href;
  if (/[\u0000-\u001f\u007f]/.test(serialized)) return null;
  return serialized;
}