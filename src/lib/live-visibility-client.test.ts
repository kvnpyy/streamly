import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchLiveCategoryChannels } from "@/lib/live-catalog-channels";
import { fetchLiveChannelSearch } from "@/lib/live-catalog-search";
import { fetchLiveShelfBatch } from "@/lib/live-catalog-shelf-batch";
import { fetchOnAirSearch } from "@/hooks/use-on-air-search";
import { applyLiveVisibility } from "@/lib/live-visibility-client";
import { browseAccountKey, usePrefs } from "@/store/preferences";

const creds = { server: "https://example.com", username: "u", password: "p" };

function setLivePicks(ids: string[] | undefined) {
  const key = browseAccountKey(creds);
  usePrefs.setState((s) => ({
    browseByAccount: {
      ...s.browseByAccount,
      [key]: { ...(s.browseByAccount[key] ?? {}), liveVisibleCategoryIds: ids },
    },
  }));
}

let fetchMock: ReturnType<typeof vi.fn>;
function lastUrl(): URL {
  return new URL(String(fetchMock.mock.calls.at(-1)![0]));
}

beforeEach(() => {
  vi.stubGlobal("window", { location: { origin: "https://test.example" } });
  fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ streams: [], matches: [], scanPool: [], shelves: [] }),
  });
  vi.stubGlobal("fetch", fetchMock);
  setLivePicks(["10", "20"]);
});

afterEach(() => {
  setLivePicks(undefined);
  vi.unstubAllGlobals();
});

describe("Live TV requests carry the category picks", () => {
  it("adds the picks to the shelf browse request (the default Live TV view)", async () => {
    await fetchLiveShelfBatch(creds, {
      region: "All",
      offset: 0,
      count: 8,
      limitPerShelf: 6,
    });
    expect(lastUrl().searchParams.get("vis")).toBe("10,20");
  });

  it("adds the picks to the All channels list but not to a single category", async () => {
    await fetchLiveCategoryChannels(creds, { categoryId: "all", limit: 50 });
    expect(lastUrl().searchParams.get("vis")).toBe("10,20");
    await fetchLiveCategoryChannels(creds, { categoryId: "10", limit: 50 });
    expect(lastUrl().searchParams.has("vis")).toBe(false);
    await fetchLiveCategoryChannels(creds, {
      categoryId: "all",
      streamIds: [1, 2],
    });
    expect(lastUrl().searchParams.has("vis")).toBe(false);
  });

  it("adds the picks to Live search and TV guide search, unless asked to search everything", async () => {
    await fetchLiveChannelSearch(creds, { q: "news", categoryId: "all" });
    expect(lastUrl().searchParams.get("vis")).toBe("10,20");
    await fetchLiveChannelSearch(creds, {
      q: "news",
      categoryId: "all",
      ignoreVisibility: true,
    });
    expect(lastUrl().searchParams.has("vis")).toBe(false);
    await fetchOnAirSearch(creds, { q: "news", categoryId: "all" });
    expect(lastUrl().searchParams.get("vis")).toBe("10,20");
    await fetchOnAirSearch(creds, {
      q: "news",
      categoryId: "all",
      ignoreVisibility: true,
    });
    expect(lastUrl().searchParams.has("vis")).toBe(false);
  });

  it("sends nothing when every category is shown", () => {
    setLivePicks(undefined);
    const url = new URL("https://test.example/api/live/catalog/channels");
    applyLiveVisibility(url, creds);
    expect(url.searchParams.has("vis")).toBe(false);
  });
});
