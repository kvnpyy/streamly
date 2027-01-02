import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin, requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import {
  readVideoProvidersSiteOptions,
  saveVideoProvidersSiteOptions,
} from "@/lib/video-providers/settings";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;
  const options = await readVideoProvidersSiteOptions();
  return adminJson({ options });
}

export async function PUT(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "video_providers.options");
  if (gate instanceof Response) return gate;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const o = (body ?? {}) as Record<string, unknown>;
  const patch: {
    healthCheckIntervalMinutes?: number;
    httpAllowlistHosts?: string[];
  } = {};
  if (o.healthCheckIntervalMinutes != null) {
    patch.healthCheckIntervalMinutes = Number(o.healthCheckIntervalMinutes);
  }
  if (Array.isArray(o.httpAllowlistHosts)) {
    patch.httpAllowlistHosts = o.httpAllowlistHosts.map((h) => String(h));
  }
  const options = await saveVideoProvidersSiteOptions(patch);
  return adminJson({ ok: true, options });
}