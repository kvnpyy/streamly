import http from "node:http";
import https from "node:https";

const M3U_UA =
  "Mozilla/5.0 (compatible; Streamly/1.0; +https://streamly.app)";

export const M3U_VERIFY_PREFIX_BYTES = 65_536;

/** Read at most `maxBytes` from the playlist response, then destroy the socket. */
export function readM3uPlaylistBytesWithLimit(
  playlistUrl: string,
  maxBytes: number,
  signal?: AbortSignal,
  opts?: { range?: boolean }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const start = (url: string, redirectsLeft: number) => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      let settled = false;
      const finish = (buf: Buffer) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(buf);
      };
      const fail = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      };

      let req: http.ClientRequest | null = null;
      let res: http.IncomingMessage | null = null;
      const cleanup = () => {
        signal?.removeEventListener("abort", onAbort);
        res?.destroy();
        req?.destroy();
      };
      const onAbort = () => {
        fail(new DOMException("Aborted", "AbortError"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });

      const u = new URL(url);
      const lib = u.protocol === "https:" ? https : http;
      const headers: Record<string, string> = {
        "User-Agent": M3U_UA,
        Accept: "application/vnd.apple.mpegurl, audio/mpegurl, */*",
      };
      if (opts?.range) {
        headers.Range = `bytes=0-${maxBytes - 1}`;
      }

      req = lib.request(u, { method: "GET", headers }, (incoming) => {
        res = incoming;
        res.socket?.setNoDelay(true);
        const code = res.statusCode ?? 0;
        if (
          code >= 300 &&
          code < 400 &&
          res.headers.location &&
          redirectsLeft > 0
        ) {
          res.resume();
          cleanup();
          start(new URL(res.headers.location, url).href, redirectsLeft - 1);
          return;
        }
        if (code < 200 || code >= 300) {
          res.resume();
          fail(new Error(`M3U playlist HTTP ${code || "error"}`));
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (chunk: Buffer) => {
          if (total >= maxBytes) return;
          const take = Math.min(chunk.length, maxBytes - total);
          if (take > 0) {
            chunks.push(chunk.subarray(0, take));
            total += take;
          }
          if (total >= maxBytes) {
            finish(Buffer.concat(chunks));
          }
        });
        res.on("end", () => {
          finish(Buffer.concat(chunks));
        });
        res.on("error", fail);
      });
      req.on("error", fail);
      req.end();
    };
    start(playlistUrl, 4);
  });
}

export function m3uPrefixLooksValid(prefix: Buffer): boolean {
  if (prefix.length < 7) return false;
  const head = prefix
    .subarray(0, Math.min(prefix.length, 4096))
    .toString("utf8")
    .replace(/^\uFEFF/, "")
    .trimStart();
  if (!head.startsWith("#EXTM3U")) return false;
  if (!/#EXTINF:/i.test(head)) return false;
  const tail = prefix.toString("utf8");
  if (/https?:\/\//i.test(tail)) return true;
  return /\.(m3u8|ts)(\?|#|\s|$)/im.test(tail);
}