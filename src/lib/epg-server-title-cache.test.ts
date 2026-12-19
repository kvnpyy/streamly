import { describe, expect, it, beforeEach } from "vitest";
import {
  clearServerEpgTitleCacheForTests,
  getBulkServerEpgEntries,
  setServerEpgTitlesBatch,
} from "@/lib/epg-server-title-cache";
import type { XtreamCredentials } from "@/lib/xtream-types";

const creds = {
  server: "https://example.test",
  username: "user",
  password: "pass",
} satisfies XtreamCredentials;

describe("setServerEpgTitlesBatch", () => {
  beforeEach(() => {
    clearServerEpgTitleCacheForTests();
  });

  it("preserves original saved-at when merging browser hints", () => {
    const savedAt = Date.now() - 90 * 60 * 1000;
    setServerEpgTitlesBatch(creds, [
      { streamId: 7, title: "Morning News", at: savedAt, endSec: 9_999_999_999 },
    ]);

    setServerEpgTitlesBatch(creds, [
      { streamId: 7, title: "Morning News", at: savedAt },
    ]);

    const entry = getBulkServerEpgEntries(creds, [7]).get(7);
    expect(entry?.at).toBe(savedAt);
    expect(entry?.endSec).toBe(9_999_999_999);
  });
});