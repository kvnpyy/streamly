import { NextRequest, NextResponse } from "next/server";
import { runAllProviderHealthChecks } from "@/lib/video-providers/health-check";

/**
 * POST /api/cron/video-providers-health
 *
 * Cron-friendly provider health refresh. Uses `DISCOVERY_CRON_SECRET` when set.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.DISCOVERY_CRON_SECRET?.trim();
  if (secret) {
    const provided =
      req.headers.get("x-discovery-cron-secret") ||
      req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (provided !== secret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const result = await runAllProviderHealthChecks();
  return NextResponse.json({ ok: true, ...result });
}