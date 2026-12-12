import { describe, expect, it } from "vitest";
import { validateUrlForSsrfProtection, validateContentType, MAX_RESPONSE_SIZE } from "./ssrf-protection";

describe("validateUrlForSsrfProtection", () => {
  it("allows private IP ranges used by IPTV providers", () => {
    // These should NOT throw - IPTV providers legitimately run on private networks
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://192.168.0.10:8080/logo.png"), "image")
    ).not.toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://10.0.0.5:25461/live/user/pass/1.m3u8"), "stream")
    ).not.toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://172.16.0.100/subtitle.srt"), "subtitle")
    ).not.toThrow();
  });

  it("allows public internet URLs", () => {
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://cdn.example.com/logo.png"), "image")
    ).not.toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("https://8.8.8.8/test"), "stream")
    ).not.toThrow();
  });

  it("blocks localhost/loopback addresses", () => {
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://localhost:3000/api/admin"), "image")
    ).toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://127.0.0.1:3000/api/admin"), "image")
    ).toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://127.1.2.3/test"), "stream")
    ).toThrow();
  });

  it("blocks cloud metadata endpoints", () => {
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://169.254.169.254/latest/meta-data/"), "image")
    ).toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://metadata.google.internal/computeMetadata/"), "stream")
    ).toThrow();
  });

  it("blocks link-local addresses", () => {
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://169.254.1.1/test"), "image")
    ).toThrow();
  });

  it("blocks special reserved addresses", () => {
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://0.0.0.0/test"), "image")
    ).toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://255.255.255.255/test"), "image")
    ).toThrow();
  });

  it("blocks IPv6 loopback", () => {
    // IPv6 addresses must be wrapped in brackets in URLs
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://[::1]/test"), "image")
    ).toThrow();
  });

  it("allows common IPTV provider ports", () => {
    // Common Xtream Codes ports
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://192.168.1.100:8080/logo.png"), "image")
    ).not.toThrow();
    
    expect(() =>
      validateUrlForSsrfProtection(new URL("http://10.0.0.1:25461/stream.m3u8"), "stream")
    ).not.toThrow();
  });
});

describe("validateContentType", () => {
  it("accepts image content types for image purpose", () => {
    expect(validateContentType("image/png", "image")).toBe(true);
    expect(validateContentType("image/jpeg", "image")).toBe(true);
    expect(validateContentType("image/webp", "image")).toBe(true);
    expect(validateContentType("application/octet-stream", "image")).toBe(true);
  });

  it("rejects non-image types for image purpose", () => {
    expect(validateContentType("text/html", "image")).toBe(false);
    expect(validateContentType("application/json", "image")).toBe(false);
  });

  it("accepts stream content types for stream purpose", () => {
    expect(validateContentType("video/mp4", "stream")).toBe(true);
    expect(validateContentType("audio/mpeg", "stream")).toBe(true);
    expect(validateContentType("application/vnd.apple.mpegurl", "stream")).toBe(true);
    expect(validateContentType("video/mp2t", "stream")).toBe(true);
    expect(validateContentType("application/octet-stream", "stream")).toBe(true);
  });

  it("accepts subtitle content types for subtitle purpose", () => {
    expect(validateContentType("text/vtt", "subtitle")).toBe(true);
    expect(validateContentType("text/plain", "subtitle")).toBe(true);
    expect(validateContentType("application/x-subrip", "subtitle")).toBe(true);
  });

  it("allows missing content-type", () => {
    expect(validateContentType(null, "image")).toBe(true);
    expect(validateContentType(null, "stream")).toBe(true);
    expect(validateContentType(null, "subtitle")).toBe(true);
  });
});

describe("MAX_RESPONSE_SIZE", () => {
  it("defines reasonable size limits", () => {
    expect(MAX_RESPONSE_SIZE.image).toBe(10 * 1024 * 1024); // 10 MB
    expect(MAX_RESPONSE_SIZE.subtitle).toBe(1.5 * 1024 * 1024); // 1.5 MB
  });
});
