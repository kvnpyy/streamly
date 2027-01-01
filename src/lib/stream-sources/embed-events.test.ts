import { describe, expect, it } from "vitest";
import { embedPlaybackProgressSec } from "@/lib/stream-sources/embed-events";

describe("embedPlaybackProgressSec", () => {
  it("reads nested currentTime from postMessage payloads", () => {
    expect(embedPlaybackProgressSec({ currentTime: 120.5 })).toBe(120.5);
    expect(embedPlaybackProgressSec({ data: { time: "90" } })).toBe(90);
  });
});