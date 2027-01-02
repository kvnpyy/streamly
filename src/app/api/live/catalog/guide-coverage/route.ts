import { computeGuideCoverageLive } from "@/lib/live-guide-coverage-server";
import type { GuideCoverageChannelInput } from "@/lib/live-guide-coverage-server";
import { requireIptvCredsFromRequest } from "@/lib/iptv-request-creds";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const MAX_CHANNELS = 8000;

type Body = {
  channels?: GuideCoverageChannelInput[];
};

export async function POST(req: NextRequest) {
  const credsOrRes = requireIptvCredsFromRequest(req);
  if (credsOrRes instanceof NextResponse) return credsOrRes;

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const raw = Array.isArray(body.channels) ? body.channels : [];
  if (!raw.length) {
    return NextResponse.json({ withGuide: [] as number[] });
  }
  if (raw.length > MAX_CHANNELS) {
    return NextResponse.json(
      { error: `Too many channels (max ${MAX_CHANNELS}).` },
      { status: 400 }
    );
  }

  const channels: GuideCoverageChannelInput[] = raw
    .filter((row) => row && Number.isFinite(row.stream_id) && row.name)
    .map((row) => ({
      stream_id: Number(row.stream_id),
      name: String(row.name),
      epg_channel_id: row.epg_channel_id ?? null,
      tvg_id: row.tvg_id ?? null,
      country_code: row.country_code ?? null,
    }));

  const nowSec = Math.floor(Date.now() / 1000);
  const result = await computeGuideCoverageLive(channels, nowSec);
  return NextResponse.json(result);
}