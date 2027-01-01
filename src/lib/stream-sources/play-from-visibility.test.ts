import { describe, expect, it } from "vitest";
import { playFromPickerSources } from "@/lib/stream-sources/play-from-visibility";

describe("Play from visibility", () => {
  it("hides the Play from picker while Sources mode is on", () => {
    expect(playFromPickerSources(true, [{ id: "s1", name: "Embed" }])).toEqual([]);
  });

  it("keeps the Play from picker when Sources mode is off", () => {
    const sources = [{ id: "s1", name: "Embed" }];
    expect(playFromPickerSources(false, sources)).toEqual(sources);
  });
});
