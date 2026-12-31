import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin, requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import {
  listAdminStreamSources,
  saveAdminStreamSources,
  validateStreamSourcesPayload,
} from "@/lib/stream-sources/store";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;
  const sources = await listAdminStreamSources();
  return adminJson({ sources });
}

export async function PUT(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "stream_sources.put");
  if (gate instanceof Response) return gate;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = validateStreamSourcesPayload(
    (body as { sources?: unknown })?.sources ?? body
  );
  if (!parsed.ok) {
    return adminJson({ error: parsed.error }, { status: 400 });
  }
  const sources = await saveAdminStreamSources(parsed.value);
  return adminJson({ ok: true, sources });
}