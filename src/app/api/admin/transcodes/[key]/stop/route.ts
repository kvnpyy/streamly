import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import {
  adminStopVodTranscodeJob,
  getVodTranscodeAdminSnapshot,
} from "@/lib/vod-transcode";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const gate = await requireStreamlyAdminMutation(req, "transcode_stop");
  if (gate instanceof NextResponse) return gate;
  const { key } = await params;
  const decoded = decodeURIComponent(key);
  const stopped = adminStopVodTranscodeJob(decoded);
  if (!stopped) {
    return adminJson({ ok: false, error: "job_not_running" }, { status: 404 });
  }
  return adminJson({
    ok: true,
    stopped: true,
    vod: getVodTranscodeAdminSnapshot(),
  });
}