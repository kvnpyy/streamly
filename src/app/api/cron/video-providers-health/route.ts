import { requireCronSecret } from "@/lib/cron-secret";
import { runAllProviderHealthChecks } from "@/lib/video-providers/health-check";
import {
  markProviderHealthRunComplete,
  providerHealthDue,
} from "@/lib/video-providers/health-schedule";
import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/cron/video-providers-health
 *
 * Cron-friendly provider health refresh. Requires `DISCOVERY_CRON_SECRET`.
 * Honors admin health-check interval (cron may ping every minute).
 */
export async function POST(req: NextRequest) {
  const gate = requireCronSecret(req);
  if (gate) return gate;

  const schedule = await providerHealthDue();
  if (!schedule.due) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: "interval_not_elapsed",
      nextRunInMs: schedule.nextRunInMs,
      intervalMinutes: schedule.intervalMinutes,
    });
  }

  const result = await runAllProviderHealthChecks();
  await markProviderHealthRunComplete();
  return NextResponse.json({ ok: true, ...result });
}