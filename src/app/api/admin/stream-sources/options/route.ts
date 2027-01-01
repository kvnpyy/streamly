import { adminJson } from "@/lib/admin-http";
import {
  readStreamSourcesSiteOptions,
  saveStreamSourcesSiteOptions,
  type StreamSourcesSiteOptions,
} from "@/lib/stream-sources/settings";
import { requireStreamlyAdmin, requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;
  const options = await readStreamSourcesSiteOptions();
  return adminJson({ options });
}

export async function PUT(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "stream_sources.options");
  if (gate instanceof Response) return gate;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const o = body as Record<string, unknown>;
  const patch: Partial<StreamSourcesSiteOptions> = {};
  if (typeof o.iptvFallbackEnabled === "boolean") {
    patch.iptvFallbackEnabled = o.iptvFallbackEnabled;
  }
  if (typeof o.braveEmbedProxyEnabled === "boolean") {
    patch.braveEmbedProxyEnabled = o.braveEmbedProxyEnabled;
  }
  const options = await saveStreamSourcesSiteOptions(patch);
  return adminJson({ ok: true, options });
}
