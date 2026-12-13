import {
  type EpgListingLike,
  epgListingsHaveParsableTimes,
  epgProgramRangeUnixSec,
} from "@/lib/epg-time";

export type EpgNowListingLike = EpgListingLike & {
  now_playing?: unknown;
  title?: string;
};

/** Decode IPTV EPG titles (provider often base64-encodes them). */
export function decodeEpgText(s: string | undefined | null): string {
  if (!s) return "";
  if (/^[A-Za-z0-9+/=\s]+$/.test(s) && s.length % 4 === 0 && s.length > 8) {
    try {
      const decoded =
        typeof atob !== "undefined"
          ? decodeURIComponent(escape(atob(s)))
          : Buffer.from(s, "base64").toString("utf-8");
      const printable = decoded.replace(/[^\x20-\x7E\u00A0-\uFFFF]/g, "");
      if (printable.length / decoded.length > 0.85) return decoded;
    } catch {
      /* not base64 */
    }
  }
  return s;
}

/**
 * Pick the listing that is on now.
 *
 * Time coverage wins. The provider's now_playing flag is only trusted when
 * no listing has parseable times, never when parseable times say otherwise.
 * When times are parseable and nothing covers nowUnixSec, returns undefined
 * (callers show no "Now") instead of guessing.
 */
export function findNowPlayingListing<T extends EpgNowListingLike>(
  listings: readonly T[] | undefined | null,
  nowUnixSec: number
): T | undefined {
  if (!listings?.length) return undefined;
  const current = listings.find((p) => {
    const r = epgProgramRangeUnixSec(p);
    return r !== null && r.start <= nowUnixSec && nowUnixSec < r.end;
  });
  if (current) return current;
  if (epgListingsHaveParsableTimes(listings as unknown as EpgListingLike[])) return undefined;
  return listings.find((p) => Number(p.now_playing) === 1);
}

/**
 * Player header "Now:" pick. Same rules as findNowPlayingListing, except that
 * when no listing has parseable times at all, the first listing is shown
 * (legacy fallback). When times are parseable and nothing covers now, returns
 * undefined so the header shows no "Now".
 */
export function pickHeaderNowListing<T extends EpgNowListingLike>(
  listings: readonly T[] | undefined | null,
  nowUnixSec: number
): T | undefined {
  if (!listings?.length) return undefined;
  const current = findNowPlayingListing(listings, nowUnixSec);
  if (current) return current;
  if (!epgListingsHaveParsableTimes(listings as unknown as EpgListingLike[])) return listings[0];
  return undefined;
}

/** Resolve current programme title from Xtream-style listings. */
export function nowPlayingTitleFromListings(
  listings: EpgNowListingLike[],
  nowUnixSec: number
): string | undefined {
  const current = findNowPlayingListing(listings, nowUnixSec);
  const raw = (current as { title?: string } | undefined)?.title;
  return raw ? decodeEpgText(raw) : undefined;
}
