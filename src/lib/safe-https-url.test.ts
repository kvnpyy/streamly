import { describe, expect, it } from "vitest";
import { parseHttpsUrlOnly } from "@/lib/safe-https-url";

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