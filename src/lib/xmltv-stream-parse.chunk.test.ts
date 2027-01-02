import { describe, expect, it } from "vitest";
import {
  createEmptyXmltvIndex,
  drainXmltvBuffer,
  parseXmltvChunk,
} from "@/lib/xmltv-stream-parse";
import { formatXmltvTimestamp } from "@/lib/epg-benchmark-fixture";

describe("xmltv stream chunk carry", () => {
  const now = Math.floor(Date.now() / 1000);
  const start = formatXmltvTimestamp(now - 60);
  const stop = formatXmltvTimestamp(now + 3600);

  it("keeps programmes larger than the read chunk when split mid-tag", () => {
    const title = "A".repeat(420);
    const block =
      `<channel id="ch1"><display-name>test</display-name></channel>` +
      `<programme channel="ch1" start="${start}" stop="${stop}">` +
      `<title>${title}</title></programme>`;
    const chunkSize = 64;
    const index = createEmptyXmltvIndex("US");
    let carry = "";
    for (let off = 0; off < block.length; off += chunkSize) {
      carry = drainXmltvBuffer(
        index,
        carry + block.slice(off, off + chunkSize),
        { nowSec: now }
      );
    }
    if (carry) drainXmltvBuffer(index, carry, { nowSec: now });
    expect(index.size).toBe(1);
    expect(index.titlePool[0]).toBe(title);
  });

  it("parses a single oversized programme in one shot", () => {
    const desc = "B".repeat(800);
    const xml =
      `<?xml version="1.0"?><tv>` +
      `<channel id="wide"><display-name>Wide</display-name></channel>` +
      `<programme channel="wide" start="${start}" stop="${stop}">` +
      `<title>Wide show</title><desc>${desc}</desc></programme></tv>`;
    const index = createEmptyXmltvIndex("US");
    parseXmltvChunk(index, xml, { nowSec: now });
    expect(index.size).toBe(1);
  });
});