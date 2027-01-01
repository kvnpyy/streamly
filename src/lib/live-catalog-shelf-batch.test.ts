import { describe, expect, it } from "vitest";
import { shelfBatchToMeta } from "./live-catalog-shelf-batch";

describe("shelfBatchToMeta", () => {
  it("treats missing preview as empty so shelf rows never throw", () => {
    const meta = shelfBatchToMeta([
      {
        id: "1",
        title: "News",
        preview: undefined as unknown as [],
        total: 5,
      },
    ]);
    expect(meta[0]?.preview).toEqual([]);
  });

  it("returns empty array when shelves payload is not an array", () => {
    expect(shelfBatchToMeta(undefined)).toEqual([]);
  });
});