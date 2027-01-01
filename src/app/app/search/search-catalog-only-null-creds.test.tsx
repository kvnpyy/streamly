import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  seriesCatalogSearchQueryOptions,
  vodCatalogSearchQueryOptions,
} from "@/lib/catalog-items-search";
import { liveChannelSearchQueryOptions } from "@/lib/live-catalog-search";
import { SearchCatalogOnlyLiveHint } from "@/app/app/search/SearchCatalogOnlyLiveHint";

describe("Search without provider creds (catalog-only)", () => {
  it("builds disabled IPTV search queries without reading creds.server", () => {
    const q = "batman";
    expect(() =>
      liveChannelSearchQueryOptions(null, q, "all", undefined, true, false, true)
    ).not.toThrow();
    expect(() =>
      vodCatalogSearchQueryOptions(null, q, true)
    ).not.toThrow();
    expect(() =>
      seriesCatalogSearchQueryOptions(null, q, true)
    ).not.toThrow();

    const live = liveChannelSearchQueryOptions(
      null,
      q,
      "all",
      undefined,
      true,
      false,
      true
    );
    expect(live.enabled).toBe(false);
  });

  it("renders catalog-only live search hint without throwing", () => {
    expect(() => renderToStaticMarkup(<SearchCatalogOnlyLiveHint />)).not.toThrow();
    const html = renderToStaticMarkup(<SearchCatalogOnlyLiveHint />);
    expect(html).toContain("IPTV provider");
    expect(html).not.toContain("Not signed in on this device");
  });
});