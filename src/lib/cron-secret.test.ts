import { afterEach, describe, expect, it } from "vitest";
import { requireCronSecret } from "@/lib/cron-secret";

describe("requireCronSecret", () => {
  const prior = process.env.DISCOVERY_CRON_SECRET;

  afterEach(() => {
    if (prior === undefined) delete process.env.DISCOVERY_CRON_SECRET;
    else process.env.DISCOVERY_CRON_SECRET = prior;
  });

  it("returns 503 when secret is unset", () => {
    delete process.env.DISCOVERY_CRON_SECRET;
    const res = requireCronSecret(new Request("http://localhost/"));
    expect(res?.status).toBe(503);
  });

  it("returns 401 when header mismatches", () => {
    process.env.DISCOVERY_CRON_SECRET = "s3cret";
    const res = requireCronSecret(
      new Request("http://localhost/", {
        headers: { "x-discovery-cron-secret": "wrong" },
      })
    );
    expect(res?.status).toBe(401);
  });

  it("returns null when authorized", () => {
    process.env.DISCOVERY_CRON_SECRET = "s3cret";
    const res = requireCronSecret(
      new Request("http://localhost/", {
        headers: { "x-discovery-cron-secret": "s3cret" },
      })
    );
    expect(res).toBeNull();
  });
});