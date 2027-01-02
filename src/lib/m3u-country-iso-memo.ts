import {
  ISO_INDEX_UNKNOWN,
  isoIndexFromTvgCountryBytes,
  isoIndexFromTvgIdBytes,
} from "@/lib/m3u-country-iso-index";

/** Hash raw attribute bytes without allocating strings (good enough for ~250 distinct values). */
function byteSpanKey(buf: Buffer, start: number, end: number): number {
  const len = end - start;
  let h = len;
  const n = Math.min(8, len);
  for (let i = 0; i < n; i++) {
    h = Math.imul(h, 31) + buf[start + i]!;
    h |= 0;
  }
  return h >>> 0;
}

/** Memoize ISO index lookups by raw tvg-country / tvg-id byte spans. */
export class M3uCountryIsoByteMemo {
  private readonly byCountry = new Map<number, number>();
  private readonly byIdSpan = new Map<number, number>();

  resolveFromSpans(
    buf: Buffer,
    tvgCountryOff: number,
    tvgCountryEnd: number,
    tvgIdOff: number,
    tvgIdEnd: number
  ): number {
    if (tvgCountryEnd > tvgCountryOff) {
      const key = byteSpanKey(buf, tvgCountryOff, tvgCountryEnd);
      let hit = this.byCountry.get(key);
      if (hit === undefined) {
        hit = isoIndexFromTvgCountryBytes(buf, tvgCountryOff, tvgCountryEnd);
        this.byCountry.set(key, hit);
      }
      if (hit !== ISO_INDEX_UNKNOWN) return hit;
    }
    if (tvgIdEnd > tvgIdOff) {
      const key = byteSpanKey(buf, tvgIdOff, tvgIdEnd);
      let hit = this.byIdSpan.get(key);
      if (hit === undefined) {
        hit = isoIndexFromTvgIdBytes(buf, tvgIdOff, tvgIdEnd);
        this.byIdSpan.set(key, hit);
      }
      if (hit !== ISO_INDEX_UNKNOWN) return hit;
    }
    return ISO_INDEX_UNKNOWN;
  }
}