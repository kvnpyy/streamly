const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/,
  /\.internal$/i,
  /\.local$/i,
  /\.lan$/i,
];

export function isPrivateOrSelfHostedHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host) return false;
  return PRIVATE_HOST_PATTERNS.some((re) => re.test(host));
}

export function mergeHttpAllowlistHosts(extra: string[] | undefined): Set<string> {
  const set = new Set<string>();
  for (const raw of extra ?? []) {
    const h = raw.trim().toLowerCase();
    if (h) set.add(h);
  }
  return set;
}

/** HTTP is allowed only for explicit admin allowlist entries. */
export function httpAllowedForHost(
  hostname: string,
  allowlist: Set<string>
): boolean {
  const host = hostname.trim().toLowerCase();
  if (!host || allowlist.size === 0) return false;
  return allowlist.has(host);
}