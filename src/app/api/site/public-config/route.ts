import {
  getPublicSiteAnnouncement,
  loadResolvedExpiredCtaFromDb,
} from "@/lib/site-settings";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public read-only site overlays (announcement banner + expired-subscription CTA). */
export async function GET() {
  const [announcement, expiredCta] = await Promise.all([
    getPublicSiteAnnouncement(),
    loadResolvedExpiredCtaFromDb(),
  ]);
  return NextResponse.json(
    { announcement, expiredCta },
    {
      headers: { "cache-control": "no-store" },
    }
  );
}