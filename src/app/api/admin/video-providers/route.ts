import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin, requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import {
  listVideoProviders,
  providerUptimePercent,
  saveVideoProviders,
  validateVideoProvidersPayload,
} from "@/lib/video-providers/store";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;
  const providers = await listVideoProviders();
  return adminJson({
    providers: providers.map((p) => ({
      ...p,
      uptimePercentage: providerUptimePercent(p),
      lastCheckedAt: p.lastCheckedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    })),
  });
}

export async function PUT(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "video_providers.put");
  if (gate instanceof Response) return gate;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = await validateVideoProvidersPayload(
    (body as { providers?: unknown })?.providers ?? body
  );
  if (!parsed.ok) {
    return adminJson({ error: parsed.error }, { status: 400 });
  }
  const providers = await saveVideoProviders(parsed.value);
  return adminJson({
    ok: true,
    providers: providers.map((p) => ({
      ...p,
      uptimePercentage: providerUptimePercent(p),
      lastCheckedAt: p.lastCheckedAt?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    })),
  });
}