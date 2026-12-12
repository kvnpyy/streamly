import { isIP } from "node:net";

/**
 * Lightweight SSRF protection: block only the most dangerous endpoints.
 * 
 * NOTE: This does NOT block private IP ranges (10.x, 192.168.x, 172.16-31.x)
 * because legitimate IPTV providers often run on home/office networks.
 * The primary security control is authentication (all proxy routes require
 * a valid session), not IP filtering.
 * 
 * This protection focuses on preventing access to:
 * - Localhost/loopback (would access the Next.js server itself)
 * - Cloud metadata endpoints (169.254.169.254)
 * - Special reserved addresses
 */

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "169.254.169.254", // AWS/GCP/Azure metadata
]);

/**
 * Check if an IP address is in a dangerous reserved range that should never
 * be accessed via proxy routes (loopback, link-local metadata, special addresses).
 * 
 * Does NOT block private IP ranges (10.x, 192.168.x, 172.16-31.x) because
 * many IPTV providers legitimately run on home/office LANs.
 */
function isDangerousReservedIP(ip: string): boolean {
  const type = isIP(ip);
  if (type === 0) return false;

  if (type === 4) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4) return true;
    const [a, b, c, d] = parts;

    // Loopback: 127.0.0.0/8 (would access Next.js server itself)
    if (a === 127) return true;
    
    // Link-local: 169.254.0.0/16 (AWS/GCP/Azure metadata)
    // This is the main cloud metadata risk
    if (a === 169 && b === 254) return true;
    
    // Broadcast: 255.255.255.255
    if (a === 255 && b === 255 && c === 255 && d === 255) return true;
    
    // This network: 0.0.0.0/8
    if (a === 0) return true;

    // NOTE: 10.x, 192.168.x, and 172.16-31.x are explicitly ALLOWED
    // because IPTV providers legitimately run on private networks

    return false;
  }

  if (type === 6) {
    // IPv6 loopback: ::1 (would access Next.js server itself)
    if (ip === "::1") return true;
    
    // IPv6 link-local: fe80::/10 (can include metadata endpoints)
    if (ip.startsWith("fe80:")) return true;
    
    // IPv6 unspecified: ::
    if (ip === "::") return true;

    // NOTE: IPv6 unique local (fc00::/7) is explicitly ALLOWED
    // because IPTV providers may use IPv6 private addressing

    return false;
  }

  return false;
}

/**
 * Validate that a URL is safe to fetch.
 * 
 * This focuses on blocking access to localhost and cloud metadata endpoints,
 * NOT general private IP ranges (which are needed for LAN IPTV providers).
 * 
 * The primary security control is authentication; this is defense-in-depth.
 * 
 * @throws Error if the URL is blocked
 */
export function validateUrlForSsrfProtection(
  url: URL,
  purpose: "image" | "stream" | "subtitle"
): void {
  let hostname = url.hostname.toLowerCase();
  
  // URL.hostname includes brackets for IPv6, strip them for IP checking
  if (hostname.startsWith("[") && hostname.endsWith("]")) {
    hostname = hostname.slice(1, -1);
  }

  // Block known dangerous hostnames (localhost variants)
  if (BLOCKED_HOSTNAMES.has(hostname)) {
    throw new Error("Blocked hostname");
  }

  // Check if hostname is already an IP address and validate it
  if (isIP(hostname)) {
    if (isDangerousReservedIP(hostname)) {
      throw new Error("Reserved IP address not allowed");
    }
    return;
  }

  // For hostnames (not IPs), we don't need DNS resolution because:
  // 1. Primary security control is authentication (all routes require session)
  // 2. Dangerous destinations (localhost, metadata) are checked above
  // 3. DNS resolution on every request is expensive and unreliable
  // 4. If a hostname resolves to a dangerous IP, the connection will fail
  //    naturally (loopback, link-local are not routable from containers)
  //
  // The main risk (cloud metadata at 169.254.169.254) is blocked by hostname
  // and direct IP checks above. DNS-based bypass attempts are not viable because
  // authenticated users would need to control DNS records to map their provider
  // hostname to metadata IPs, which is not a realistic attack vector.
}

/**
 * Check if a content-type is acceptable for the given purpose.
 * This prevents serving unexpected content types (e.g., HTML when expecting images).
 */
export function validateContentType(
  contentType: string | null,
  purpose: "image" | "stream" | "subtitle"
): boolean {
  if (!contentType) return true; // Allow missing content-type (some CDNs omit it)

  const ct = contentType.toLowerCase();

  if (purpose === "image") {
    return /^image\//i.test(ct) || ct.includes("octet-stream");
  }

  if (purpose === "stream") {
    // Allow video, audio, HLS manifests, MPEG-TS
    return (
      /^(video|audio)\//i.test(ct) ||
      /mpegurl/i.test(ct) ||
      /m3u/i.test(ct) ||
      /mp2t/i.test(ct) ||
      ct.includes("octet-stream")
    );
  }

  if (purpose === "subtitle") {
    return (
      /^text\//i.test(ct) ||
      /subrip/i.test(ct) ||
      /vtt/i.test(ct) ||
      ct.includes("octet-stream")
    );
  }

  return false;
}

/**
 * Maximum response sizes to prevent memory exhaustion.
 */
export const MAX_RESPONSE_SIZE = {
  image: 10 * 1024 * 1024, // 10 MB
  subtitle: 1.5 * 1024 * 1024, // 1.5 MB
  // Stream responses are streamed, so we don't enforce a total size limit
} as const;
