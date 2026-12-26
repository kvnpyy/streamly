import {
  getSiteExpiredCtaDbConfig,
  loadResolvedExpiredCtaFromDb,
  setSiteSettingJson,
  SITE_SETTING_EXPIRED_CTA,
  validateExpiredCtaPayload,
} from "@/lib/site-settings";
import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin, requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof NextResponse) return gate;
  const config = await getSiteExpiredCtaDbConfig();
  const preview = await loadResolvedExpiredCtaFromDb();
  return adminJson({ ok: true, config, preview });
}

export async function PUT(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "expired_cta_save");
  if (gate instanceof NextResponse) return gate;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = validateExpiredCtaPayload(body);
  if (!parsed.ok) {
    return adminJson({ error: parsed.error }, { status: 400 });
  }
  await setSiteSettingJson(SITE_SETTING_EXPIRED_CTA, parsed.value);
  const preview = await loadResolvedExpiredCtaFromDb();
  return adminJson({ ok: true, config: parsed.value, preview });
}