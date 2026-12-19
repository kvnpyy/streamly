import { describe, expect, it } from "vitest";
import { EPG_CACHE_TTL_MS } from "@/lib/epg-constants";
import { isEpgTitleCacheFresh } from "@/lib/epg-cache-fresh";

describe("isEpgTitleCacheFresh", () => {
  const nowMs = 1_700_000_000_000;
  const nowSec = Math.floor(nowMs / 1000);

  it("expires rows when programme end is in the past", () => {
    expect(
      isEpgTitleCacheFresh(
        { title: "Late night movie", at: nowMs - 60_000, endSec: nowSec - 60 },
        nowMs
      )
    ).toBe(false);
  });

  it("keeps rows with a future end even when saved-at is old", () => {
    expect(
      isEpgTitleCacheFresh(
        { title: "Long block", at: nowMs - EPG_CACHE_TTL_MS - 1, endSec: nowSec + 900 },
        nowMs
      )
    ).toBe(true);
  });

  it("falls back to saved-at TTL when end is unknown", () => {
    expect(
      isEpgTitleCacheFresh(
        { title: "News", at: nowMs - EPG_CACHE_TTL_MS + 1 },
        nowMs
      )
    ).toBe(true);
    expect(
      isEpgTitleCacheFresh(
        { title: "News", at: nowMs - EPG_CACHE_TTL_MS - 1 },
        nowMs
      )
    ).toBe(false);
  });
});