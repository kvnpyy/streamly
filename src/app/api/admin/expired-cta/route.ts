import {
  getSiteExpiredCtaDbConfig,
  loadResolvedExpiredCtaFromDb,
  setSiteSettingJson,
  SITE_SETTING_EXPIRED_CTA,
  validateExpiredCtaPayload,
} from "@/lib/site-settings";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  const config = await getSiteExpiredCtaDbConfig();
  const preview = await loadResolvedExpiredCtaFromDb();
  return NextResponse.json({ ok: true, config, preview });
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
  const parsed = validateExpiredCtaPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  await setSiteSettingJson(SITE_SETTING_EXPIRED_CTA, parsed.value);
  const preview = await loadResolvedExpiredCtaFromDb();
  return NextResponse.json({ ok: true, config: parsed.value, preview });
}