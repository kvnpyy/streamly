import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CatalogSimilarImdbShelf } from "@/components/sources/CatalogSimilarImdbShelf";

describe("CatalogSimilarImdbShelf", () => {
  it('labels the row "More like this"', () => {
    const html = renderToStaticMarkup(
      <CatalogSimilarImdbShelf
        kind="movie"
        items={[
          {
            imdbId: "tt0137523",
            title: "Fight Club",
            year: "1999",
          },
        ]}
      />
    );
    expect(html).toMatch(/>\s*More like this\s*</);
    expect(html).not.toMatch(/>\s*Because you watched\s*</);
  });
});