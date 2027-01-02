import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import {
  getVideoProviderById,
  listVideoProviders,
} from "@/lib/video-providers/store";
import {
  runAllProviderHealthChecks,
  runHealthCheckForProvider,
} from "@/lib/video-providers/health-check";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST — run health checks for all active providers, or one provider when `providerId` is set. */
export async function POST(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "video_providers.health");
  if (gate instanceof Response) return gate;
  let providerId: string | undefined;
  try {
    const body = await req.json().catch(() => ({}));
    providerId = String((body as { providerId?: string }).providerId ?? "").trim() || undefined;
  } catch {
  }

  if (providerId) {
    const row = await getVideoProviderById(providerId);
    if (!row) {
      return adminJson({ error: "Provider not found" }, { status: 404 });
    }
    const result = await runHealthCheckForProvider(row);
    return adminJson({
      ok: true,
      checked: 1,
      up: result.ok ? 1 : 0,
      results: [result],
    });
  }

  const summary = await runAllProviderHealthChecks();
  return adminJson({ ok: true, ...summary });
}