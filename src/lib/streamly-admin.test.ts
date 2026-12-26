import { afterEach, describe, expect, it } from "vitest";
import {
  isStreamlyAdminEmail,
  parseStreamlyAdminEmails,
} from "@/lib/streamly-admin-allowlist";

const ENV = "STREAMLY_ADMIN_EMAILS";

afterEach(() => {
  delete process.env[ENV];
});

describe("streamly-admin", () => {
  it("defaults to Kevin's email when env is unset", () => {
    expect(isStreamlyAdminEmail("kevin.payoyo96@gmail.com")).toBe(true);
    expect(isStreamlyAdminEmail("other@example.com")).toBe(false);
  });

  it("parses comma-separated allowlist case-insensitively", () => {
    process.env[ENV] = " Admin@Example.COM , bob@test.org ";
    const set = parseStreamlyAdminEmails();
    expect(set.has("admin@example.com")).toBe(true);
    expect(set.has("bob@test.org")).toBe(true);
    expect(isStreamlyAdminEmail("ADMIN@example.com")).toBe(true);
  });
});