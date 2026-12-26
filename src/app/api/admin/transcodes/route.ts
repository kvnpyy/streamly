import { getLiveRemuxAdminSnapshot } from "@/lib/live-copy-remux";
import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import { getVodTranscodeAdminSnapshot } from "@/lib/vod-transcode";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  return adminJson({
    ok: true,
    vod: getVodTranscodeAdminSnapshot(),
    liveRemux: getLiveRemuxAdminSnapshot(),
  });
}