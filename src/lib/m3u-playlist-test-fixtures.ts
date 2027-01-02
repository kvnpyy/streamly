import { Readable } from "node:stream";

const DEFAULT_LOGO_HOST = "logos.dummy.example.test";
const DEFAULT_STREAM_HOST = "dummy-streams.example.test";

/** ~207 bytes per entry — 100k lines ≈ 20.7MB (matches audit fixture). */
export function m3uLiveEntryLines(
  index: number,
  opts?: {
    logoHost?: string;
    streamHost?: string;
    withTvgCountry?: boolean;
    withTvgId?: boolean;
  }
): string {
  const logoHost = opts?.logoHost ?? DEFAULT_LOGO_HOST;
  const streamHost = opts?.streamHost ?? DEFAULT_STREAM_HOST;
  const group = index % 50;
  const logo = index % 200;
  const pad = "x".repeat(62);
  const countries = ["US", "CA", "GB", "DE", "AO", "BB", ""];
  const cc = countries[index % countries.length]!;
  const tvgCountry =
    opts?.withTvgCountry && cc ? ` tvg-country="${cc.toLowerCase()}"` : "";
  const tvgId = opts?.withTvgId
    ? `tvg-id="ch${index}.us@HD"`
    : `tvg-id="id-${index}"`;
  return (
    `#EXTINF:-1 ${tvgId} tvg-logo="http://${logoHost}/icons/${logo}.png"${tvgCountry} ` +
    `group-title="Group ${group}" x-audit-padding="${pad}",Ch ${index}\n` +
    `http://${streamHost}/live/stream-${index}.m3u8\n`
  );
}

/**
 * Node Readable that emits a large M3U body in byte chunks (not pre-split lines).
 */
export function createStreamingM3uReadable(
  entryCount: number,
  opts?: {
    linesPerPush?: number;
    withTvgCountry?: boolean;
    withTvgId?: boolean;
  }
): Readable {
  const linesPerPush = opts?.linesPerPush ?? 400;
  let index = 0;
  let headerSent = false;

  return new Readable({
    read() {
      if (!headerSent) {
        headerSent = true;
        this.push("#EXTM3U\n");
      }
      if (index >= entryCount) {
        this.push(null);
        return;
      }
      let chunk = "";
      for (let n = 0; n < linesPerPush && index < entryCount; n++, index++) {
        chunk += m3uLiveEntryLines(index, opts);
      }
      this.push(chunk);
    },
  });
}

export function approximateM3uBodyBytes(entryCount: number): number {
  const lineBytes = Buffer.byteLength(m3uLiveEntryLines(0), "utf8");
  return lineBytes * entryCount + Buffer.byteLength("#EXTM3U\n", "utf8");
}