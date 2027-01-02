import { NextResponse } from "next/server";

export function cronSecretConfigured(): boolean {
  return Boolean(process.env.DISCOVERY_CRON_SECRET?.trim());
}

/** Fail closed when DISCOVERY_CRON_SECRET is unset; otherwise require matching header. */
export function requireCronSecret(req: Request): Response | null {
  const secret = process.env.DISCOVERY_CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: "Cron secret not configured" },
      { status: 503 }
    );
  }
  const provided =
    req.headers.get("x-discovery-cron-secret") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (provided !== secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}