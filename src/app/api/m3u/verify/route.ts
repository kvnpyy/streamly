import { verifyIptvPlaylistCredentials } from "@/lib/iptv-playlist-server";
import { normalizeIptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Verify a plain M3U playlist URL (no Stream account required). */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const creds = normalizeIptvPlaylistCredentials(
    (body as { creds?: unknown }).creds ??
      (typeof (body as { playlistUrl?: string }).playlistUrl === "string"
        ? {
            kind: "plain-m3u",
            playlistUrl: (body as { playlistUrl: string }).playlistUrl,
          }
        : null)
  );
  if (!creds || creds.kind !== "plain-m3u") {
    return NextResponse.json({ error: "Invalid M3U playlist URL." }, { status: 400 });
  }

  const verified = await verifyIptvPlaylistCredentials(creds);
  if (!verified.ok) {
    return NextResponse.json({ error: verified.error }, { status: 502 });
  }
  return NextResponse.json({ ok: true, account: verified.account, creds });
}