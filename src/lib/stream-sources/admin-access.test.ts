import { describe, expect, it } from "vitest";
import { isStreamlyAdminEmail } from "@/lib/streamly-admin-allowlist";

describe("admin-only stream sources", () => {
  const ENV = "STREAMLY_ADMIN_EMAILS";

  it("allows configured owner emails only", () => {
    process.env[ENV] = "owner@streamly.test";
    expect(isStreamlyAdminEmail("owner@streamly.test")).toBe(true);
    expect(isStreamlyAdminEmail("viewer@example.com")).toBe(false);
    delete process.env[ENV];
  });
});