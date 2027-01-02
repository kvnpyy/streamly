import { describe, expect, it } from "vitest";
import {
  httpAllowedForHost,
  mergeHttpAllowlistHosts,
} from "@/lib/video-providers/http-policy";

describe("httpAllowedForHost", () => {
  it("denies http when allowlist is empty", () => {
    const empty = mergeHttpAllowlistHosts([]);
    expect(httpAllowedForHost("media.example.internal", empty)).toBe(false);
  });

  it("allows http only for hosts on the allowlist", () => {
    const allow = mergeHttpAllowlistHosts(["media.example.internal"]);
    expect(httpAllowedForHost("media.example.internal", allow)).toBe(true);
    expect(httpAllowedForHost("other.example", allow)).toBe(false);
  });
});