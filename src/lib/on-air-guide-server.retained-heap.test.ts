import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveStream } from "@/lib/xtream-types";
import { heapUsedAfterGc, mb } from "@/lib/gc-heap-test-utils";

vi.mock("@/lib/xtream-upstream-fetch", () => ({
  fetchXtreamPanelWithRetry: vi.fn(),
}));

const { fetchXtreamPanelWithRetry } = await import("@/lib/xtream-upstream-fetch");

function miniXml(account: number): string {
  const programmes = Array.from({ length: 2_200 }, (_, i) => {
    const start = 20260102080000 + i * 100;
    return `<programme start="${start} +0000" stop="${start + 200} +0000" channel="ch-${account}-${i % 30}"><title>Show ${account}-${i}</title></programme>`;
  }).join("");
  const channels = Array.from(
    { length: 30 },
    (_, i) => `<channel id="ch-${account}-${i}"><display-name>Ch ${i}</display-name></channel>`
  ).join("");
  return `<?xml version="1.0"?><tv>${channels}${programmes}</tv>`;
}

function xmlResponse(xml: string): Response {
  return new Response(xml, {
    status: 200,
    headers: { "content-type": "application/xml" },
  });
}

const streams: LiveStream[] = [
  {
    num: 1,
    stream_id: 1,
    name: "One HD",
    stream_type: "live",
    category_id: "1",
    stream_icon: "",
    added: "0",
    tv_archive: 0,
    direct_source: "http://x/1.m3u8",
  },
];

describe("on-air guide server retained heap", () => {
  afterEach(async () => {
    const mod = await import("@/lib/on-air-guide-server");
    mod.clearOnAirGuideCacheForTests();
    vi.mocked(fetchXtreamPanelWithRetry).mockReset();
  });

  it("bounds cached guide indices by byte budget after many accounts", async () => {
    const mod = await import("@/lib/on-air-guide-server");
    expect(typeof mod.onAirGuideCacheBytesForTests).toBe("function");
    const baseline = heapUsedAfterGc();

    vi.mocked(fetchXtreamPanelWithRetry).mockImplementation(async (url) => {
      const hit = String(url).match(/username=(user\d+)/);
      const account = hit ? Number(hit[1]!.replace("user", "")) : 0;
      return xmlResponse(miniXml(account));
    });

    for (let a = 0; a < 20; a++) {
      await mod.getOnAirGuide(
        {
          server: `http://panel-${a}.example`,
          username: `user${a}`,
          password: "pass",
        },
        streams
      );
    }

    expect(mod.onAirGuideCacheEntryCountForTests()).toBeLessThanOrEqual(24);
    expect(mod.onAirGuideCacheBytesForTests()).toBeLessThanOrEqual(
      mod.ON_AIR_GUIDE_MAX_CACHE_BYTES
    );

    mod.clearOnAirGuideCacheForTests();
    const retainedMb = mb(heapUsedAfterGc() - baseline);
    console.info(`[retained-heap] on-air-guide retainedMb=${retainedMb.toFixed(2)}`);
    expect(retainedMb).toBeLessThan(20);
  });
});