import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { Readable } from "node:stream";
import {
  materializeM3uLiveStream,
  m3uCatalogStreamCount,
} from "@/lib/m3u-compact-catalog";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";

function legacyStableStreamId(streamUrl: string, index: number): number {
  const h = createHash("sha256").update(streamUrl, "utf8").digest();
  const n = h.readUInt32BE(0);
  return n === 0 ? index + 1 : n;
}

describe("M3U stream_id assignment", () => {
  it("uses sequential ids so hash collisions cannot drop channels", async () => {
    const seen = new Map<number, string>();
    let urlA = "";
    let urlB = "";
    for (let i = 0; i < 600_000; i++) {
      const url = `http://dummy-streams.example.test/live/collision-probe-${i}.m3u8`;
      const id = legacyStableStreamId(url, i);
      const prev = seen.get(id);
      if (prev) {
        urlA = prev;
        urlB = url;
        break;
      }
      seen.set(id, url);
    }
    expect(urlA).not.toBe("");
    expect(legacyStableStreamId(urlA, 0)).toBe(legacyStableStreamId(urlB, 1));

    const body = Readable.from(
      [
        "#EXTM3U",
        '#EXTINF:-1 group-title="News",Alpha',
        urlA,
        '#EXTINF:-1 group-title="News",Beta',
        urlB,
      ].join("\n")
    );
    const { columns } = await buildM3uLiveCatalogFromStream(body);
    expect(m3uCatalogStreamCount(columns)).toBe(2);
    expect(materializeM3uLiveStream(columns, 1)?.name).toBe("Alpha");
    expect(materializeM3uLiveStream(columns, 2)?.name).toBe("Beta");
  });
});