/** Resolve a cached M3U path suffix (or full URL) to an absolute playback URL. */
export function resolveM3uDirectSource(
  directSource: string | undefined,
  m3uStreamUrlPrefix?: string
): string {
  const ds = directSource?.trim() ?? "";
  const prefix = m3uStreamUrlPrefix?.trim() ?? "";
  if (!ds) return prefix;
  if (/^https?:\/\//i.test(ds)) return ds;
  return prefix ? `${prefix}${ds}` : ds;
}