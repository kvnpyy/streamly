/**
 * Normalize admin URL input before https validation (bare hosts, scheme-relative, http→https).
 * Dangerous schemes are left unchanged so parseHttpsUrlOnly rejects them.
 */
export function coerceHttpsUrlInput(raw: string): string {
  const url = raw.trim();
  if (!url) return url;
  if (/^\s*javascript:/i.test(url) || /^\s*data:/i.test(url) || /^\s*blob:/i.test(url)) {
    return url;
  }
  if (/^https:\/\//i.test(url)) return url;
  if (/^http:\/\//i.test(url)) return url.replace(/^http:\/\//i, "https://");
  if (/^\/\//.test(url)) return `https:${url}`;
  const colon = url.indexOf(":");
  const slash = url.indexOf("/");
  if (colon === -1 || (slash !== -1 && colon > slash)) {
    return `https://${url}`;
  }
  return url;
}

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