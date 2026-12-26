import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import {
  runVodTranscodeMaintenanceSweep,
  getVodTranscodeAdminSnapshot,
} from "@/lib/vod-transcode";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  const result = await runVodTranscodeMaintenanceSweep();
  return NextResponse.json({
    ok: true,
    ...result,
    vod: getVodTranscodeAdminSnapshot(),
  });
}