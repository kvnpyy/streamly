import { describe, expect, it } from "vitest";
import {
  initialProviderPlaybackState,
  providerPlaybackReducer,
  providerServerLabel,
} from "@/lib/provider-playback-reducer";

describe("providerPlaybackReducer", () => {
  it("resets into loading with server total", () => {
    const next = providerPlaybackReducer(initialProviderPlaybackState(), {
      type: "reset",
      serverTotal: 4,
    });
    expect(next.phase).toBe("loading");
    expect(next.serverTotal).toBe(4);
  });

  it("shows optimizing copy phase", () => {
    const base = providerPlaybackReducer(initialProviderPlaybackState(), {
      type: "reset",
      serverTotal: 2,
    });
    const next = providerPlaybackReducer(base, { type: "optimizing" });
    expect(next.phase).toBe("optimizing");
  });

  it("labels server index for UI", () => {
    expect(providerServerLabel(2, 4)).toBe("Server 2 of 4");
  });
});