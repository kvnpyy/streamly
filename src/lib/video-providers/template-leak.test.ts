import { describe, expect, it } from "vitest";
import { assertNoSourceConfigLeak } from "@/lib/stream-sources/shared-playback";
import { templateLeakNeedles } from "@/lib/video-providers/template";

describe("templateLeakNeedles", () => {
  it("omits static templates from leak checks", () => {
    const needles = templateLeakNeedles([
      "https://cdn.example/static/master.m3u8",
      "https://cdn.example/{media_id}/master.m3u8",
    ]);
    expect(needles).toEqual(["https://cdn.example/{media_id}/master.m3u8"]);
    expect(() =>
      assertNoSourceConfigLeak(
        {
          streams: [
            {
              url: "https://cdn.example/static/master.m3u8",
            },
          ],
        },
        needles
      )
    ).not.toThrow();
  });
});