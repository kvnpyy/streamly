import { describe, expect, it } from "vitest";
import { sessionInvalidatedByPasswordChange } from "@/lib/auth-session-invalidation";

describe("sessionInvalidatedByPasswordChange", () => {
  it("invalidates tokens issued before password change", () => {
    const changedMs = 1_700_000_000_000;
    const iatBefore = Math.floor((changedMs - 60_000) / 1000);
    expect(
      sessionInvalidatedByPasswordChange({
        tokenIatSec: iatBefore,
        passwordChangedAtMs: changedMs,
      })
    ).toBe(true);
  });

  it("keeps tokens issued after password change", () => {
    const changedMs = 1_700_000_000_000;
    const iatAfter = Math.floor((changedMs + 60_000) / 1000);
    expect(
      sessionInvalidatedByPasswordChange({
        tokenIatSec: iatAfter,
        passwordChangedAtMs: changedMs,
      })
    ).toBe(false);
  });
});