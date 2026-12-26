import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import {
  runVodTranscodeMaintenanceSweep,
  getVodTranscodeAdminSnapshot,
} from "@/lib/vod-transcode";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "transcodes_reap");
  if (gate instanceof NextResponse) return gate;
  const result = await runVodTranscodeMaintenanceSweep();
  return adminJson({
    ok: true,
    ...result,
    vod: getVodTranscodeAdminSnapshot(),
  });
}