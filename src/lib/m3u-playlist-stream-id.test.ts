import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { Readable } from "node:stream";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";

/** Previous 32-bit hash ID (audit caught collisions at 100k scale). */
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
    const built = await buildM3uLiveCatalogFromStream(body);
    expect(built.streams).toHaveLength(2);
    expect(built.streams[0]!.stream_id).toBe(1);
    expect(built.streams[1]!.stream_id).toBe(2);
    expect(new Set(built.streams.map((s) => s.stream_id)).size).toBe(2);
  });
});