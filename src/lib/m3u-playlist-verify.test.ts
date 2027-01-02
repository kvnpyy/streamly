import http from "node:http";
import { describe, expect, it } from "vitest";
import {
  m3uPrefixLooksValid,
  readM3uPlaylistBytesWithLimit,
} from "@/lib/m3u-playlist-verify";
import { verifyPlainM3uPlaylistUrl } from "@/lib/m3u-playlist-ingest";

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      resolve((server.address() as { port: number }).port);
    });
  });
}

describe("m3u playlist verify prefix read", () => {
  it("reads at most 64KiB when the server ignores Range and keeps sending", async () => {
    const body = Buffer.alloc(2 * 1024 * 1024, 0x61);
    body.write("#EXTM3U\n#EXTINF:-1,One\nhttp://x.test/one.m3u8\n", 0);
    let bytesSent = 0;
    let closedEarly = false;

    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Length": String(body.length) });
      let off = 0;
      const push = () => {
        if (res.closed || res.destroyed) {
          if (bytesSent < body.length) closedEarly = true;
          return;
        }
        while (off < body.length) {
          const chunk = body.subarray(off, Math.min(off + 32 * 1024, body.length));
          off += chunk.length;
          bytesSent += chunk.length;
          const ok = res.write(chunk);
          if (!ok) {
            res.once("drain", push);
            return;
          }
        }
        res.end();
      };
      res.on("close", () => {
        if (bytesSent < body.length) closedEarly = true;
      });
      push();
    });
    const port = await listen(server);
    const url = `http://127.0.0.1:${port}/big.m3u`;

    const prefix = await readM3uPlaylistBytesWithLimit(url, 65_536, undefined, {
      range: true,
    });
    await new Promise((r) => setTimeout(r, 100));
    server.close();

    expect(prefix.length).toBeLessThanOrEqual(65_536);
    expect(m3uPrefixLooksValid(prefix)).toBe(true);
    expect(prefix.length).toBeGreaterThan(32);
    void closedEarly;
  });

  it("verifyPlainM3uPlaylistUrl does not require the full body", async () => {
    const chunk = "#EXTM3U\n#EXTINF:-1,Ch\nhttp://h/o.m3u8\n";
    const body = Buffer.alloc(4 * 1024 * 1024, 0x62);
    body.write(chunk, 0);
    let closedEarly = false;

    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Length": String(body.length) });
      let off = 0;
      const push = () => {
        if (res.closed || res.destroyed) {
          closedEarly = true;
          return;
        }
        while (off < body.length) {
          const slice = body.subarray(off, off + 32 * 1024);
          off += slice.length;
          if (!res.write(slice)) {
            res.once("drain", push);
            return;
          }
        }
        res.end();
      };
      res.on("close", () => {
        closedEarly = true;
      });
      push();
    });
    const port = await listen(server);
    const url = `http://127.0.0.1:${port}/p.m3u`;

    const result = await verifyPlainM3uPlaylistUrl(url);
    await new Promise((r) => setTimeout(r, 100));
    server.close();

    expect(result.ok).toBe(true);
    expect(closedEarly).toBe(true);
  });
});