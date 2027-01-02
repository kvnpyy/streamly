import { requireCronSecret } from "@/lib/cron-secret";
import { syncSportsEventsToDb } from "@/lib/discovery/sports-sync";
import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/discovery/sync-sports?region=US
 *
 * Cron-friendly BALLDONTLIE MMA events refresh.
 */
export async function POST(req: NextRequest) {
  const gate = requireCronSecret(req);
  if (gate) return gate;

  const region = req.nextUrl.searchParams.get("region")?.trim() || "US";
  const result = await syncSportsEventsToDb(region);
  if (!result) {
    return NextResponse.json(
      { error: "BALLDONTLIE_API_KEY not configured" },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    region: result.region,
    eventCount: result.eventCount,
    syncedAt: result.syncedAt.toISOString(),
  });
}
