import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import {
  adminStopVodTranscodeJob,
  getVodTranscodeAdminSnapshot,
} from "@/lib/vod-transcode";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ key: string }> };

export async function POST(_req: Request, { params }: Params) {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  const { key } = await params;
  const decoded = decodeURIComponent(key);
  const stopped = adminStopVodTranscodeJob(decoded);
  if (!stopped) {
    return NextResponse.json(
      { ok: false, error: "job_not_running" },
      { status: 404 }
    );
  }
  return NextResponse.json({
    ok: true,
    stopped: true,
    vod: getVodTranscodeAdminSnapshot(),
  });
}