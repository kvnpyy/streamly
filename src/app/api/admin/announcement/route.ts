import {
  getSiteAnnouncement,
  setSiteSettingJson,
  SITE_SETTING_ANNOUNCEMENT,
  validateAnnouncementPayload,
} from "@/lib/site-settings";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  const announcement = await getSiteAnnouncement();
  return NextResponse.json({ ok: true, announcement });
}

export async function PUT(req: NextRequest) {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = validateAnnouncementPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  await setSiteSettingJson(SITE_SETTING_ANNOUNCEMENT, parsed.value);
  return NextResponse.json({ ok: true, announcement: parsed.value });
}