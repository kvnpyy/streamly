import { describe, expect, it } from "vitest";
import { browseAccountKey } from "@/lib/browse-account-key";

describe("browseAccountKey", () => {
  it("normalizes server and joins username", () => {
    expect(
      browseAccountKey({
        server: "http://panel.example.com/",
        username: " demo ",
      })
    ).toBe("http://panel.example.com|demo");
  });
});