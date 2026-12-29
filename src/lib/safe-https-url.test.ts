import { describe, expect, it } from "vitest";
import {
  coerceHttpsUrlInput,
  parseAdminHttpsUrl,
  parseHttpsUrlOnly,
  sanitizeAdminHttpsUrlInput,
} from "@/lib/safe-https-url";

describe("parseHttpsUrlOnly", () => {
  it("accepts clean https URLs", () => {
    expect(parseHttpsUrlOnly("https://example.com/path")).toBe(
      "https://example.com/path"
    );
  });

  it("rejects http, javascript, and data", () => {
    expect(parseHttpsUrlOnly("http://example.com/")).toBeNull();
    expect(parseHttpsUrlOnly("javascript:alert(1)")).toBeNull();
    expect(parseHttpsUrlOnly("data:text/html,hi")).toBeNull();
  });

  it("rejects embedded credentials and control characters", () => {
    expect(parseHttpsUrlOnly("https://user:pass@example.com/")).toBeNull();
    expect(parseHttpsUrlOnly("https://evil.com/\u0007")).toBeNull();
  });
});

describe("coerceHttpsUrlInput", () => {
  it("prepends https for bare hostnames", () => {
    expect(coerceHttpsUrlInput("example.com/path")).toBe("https://example.com/path");
    expect(coerceHttpsUrlInput("  iptvwebplayer.org/providers  ")).toBe(
      "https://iptvwebplayer.org/providers"
    );
  });

  it("upgrades http to https", () => {
    expect(coerceHttpsUrlInput("http://example.com/")).toBe("https://example.com/");
  });

  it("leaves dangerous schemes for parseHttpsUrlOnly to reject", () => {
    expect(coerceHttpsUrlInput("javascript:alert(1)")).toBe("javascript:alert(1)");
  });
});

describe("sanitizeAdminHttpsUrlInput + parseAdminHttpsUrl", () => {
  it("unwraps smart quotes and angle brackets", () => {
    expect(sanitizeAdminHttpsUrlInput("\u201chttps://example.com/a\u201d")).toBe(
      "https://example.com/a"
    );
    expect(parseAdminHttpsUrl("<https://example.com/b>")).toBe("https://example.com/b");
    expect(parseAdminHttpsUrl("`https://example.com/c`")).toBe("https://example.com/c");
  });

  it("accepts markdown link paste", () => {
    expect(parseAdminHttpsUrl("[Partner](https://example.com/aff)")).toBe(
      "https://example.com/aff"
    );
  });
});