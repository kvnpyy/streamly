/**
 * Settings -> Category visibility for Live TV, as it travels to the catalog API.
 *
 * The browser sends the allowed category ids as one "vis" query param on the
 * requests that span every category ("All" channels, shelf browse, search, TV
 * guide search). The server filters before it pages or caps, so hidden
 * categories never use up the page. Pure helpers: no store, no React.
 */

export const LIVE_VISIBILITY_PARAM = "vis";

/** Longest id list sent in a URL (about 8 KB). Larger picks are not sent. */
export const MAX_LIVE_VISIBILITY_IDS = 1200;

/** Comma list for the URL, or undefined = no filter (empty, missing or too long). */
export function encodeLiveVisibilityParam(
  ids: readonly string[] | undefined
): string | undefined {
  if (!ids || ids.length === 0) return undefined;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    const id = String(raw).trim();
    if (!id || id.includes(",") || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  if (out.length === 0 || out.length > MAX_LIVE_VISIBILITY_IDS) return undefined;
  return out.join(",");
}

/** Server side: the allowed category ids, or undefined = show every category. */
export function parseLiveVisibilityParam(
  raw: string | null | undefined
): Set<string> | undefined {
  if (!raw) return undefined;
  const set = new Set<string>();
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (id) set.add(id);
    if (set.size >= MAX_LIVE_VISIBILITY_IDS) break;
  }
  return set.size > 0 ? set : undefined;
}

/** Short stable token for react-query keys (changes whenever the picks change). */
export function liveVisibilityKey(ids: readonly string[] | undefined): string {
  const param = encodeLiveVisibilityParam(ids);
  if (!param) return "";
  const sorted = param.split(",").sort().join(",");
  let h = 5381;
  for (let i = 0; i < sorted.length; i++) {
    h = ((h << 5) + h + sorted.charCodeAt(i)) | 0;
  }
  return "vis" + (h >>> 0).toString(36) + "." + sorted.length;
}

/** Keep only items whose category is allowed (undefined = keep all). */
export function filterByVisibleCategory<
  T extends { category_id?: string | number | null },
>(items: T[], allowed: ReadonlySet<string> | undefined): T[] {
  if (!allowed) return items;
  return items.filter((s) => allowed.has(String(s.category_id)));
}
