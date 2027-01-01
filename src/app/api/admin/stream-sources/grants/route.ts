import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  disableSourcesModeIfNoGrants,
  enableSourcesModeFromGrant,
} from "@/lib/stream-sources/mode";
import { adminJson } from "@/lib/admin-http";
import {
  grantSourceToUser,
  listGrantsForSource,
  revokeSourceFromUser,
} from "@/lib/stream-sources/grants";
import { listAdminStreamSources } from "@/lib/stream-sources/store";
import { requireStreamlyAdmin, requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sourceExists(sourceId: string, sourceIds: Set<string>): boolean {
  return sourceIds.has(sourceId);
}

export async function GET(req: NextRequest) {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;
  const sourceId = req.nextUrl.searchParams.get("sourceId")?.trim() ?? "";
  if (!sourceId) {
    return adminJson({ error: "sourceId is required" }, { status: 400 });
  }
  const sources = await listAdminStreamSources();
  const ids = new Set(sources.map((s) => s.id));
  if (!sourceExists(sourceId, ids)) {
    return adminJson({ error: "Unknown source" }, { status: 404 });
  }
  const grants = await listGrantsForSource(sourceId);
  return adminJson({ grants });
}

export async function POST(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "stream_sources.grant");
  if (gate instanceof Response) return gate;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const o = body as Record<string, unknown>;
  const sourceId = String(o.sourceId ?? "").trim();
  const userId = String(o.userId ?? "").trim();
  const email = String(o.email ?? "").trim().toLowerCase();
  if (!sourceId) {
    return adminJson({ error: "sourceId is required" }, { status: 400 });
  }
  const sources = await listAdminStreamSources();
  const ids = new Set(sources.map((s) => s.id));
  if (!sourceExists(sourceId, ids)) {
    return adminJson({ error: "Unknown source" }, { status: 404 });
  }

  let targetUserId = userId;
  if (!targetUserId && email) {
    const row = await getDb()
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .get();
    if (!row) {
      return adminJson({ error: "No account with that email" }, { status: 404 });
    }
    targetUserId = row.id;
  }
  if (!targetUserId) {
    return adminJson({ error: "userId or email is required" }, { status: 400 });
  }

  await grantSourceToUser({
    sourceId,
    userId: targetUserId,
    grantedByUserId: gate.userId,
  });
  await enableSourcesModeFromGrant(targetUserId, gate.userId);
  const grants = await listGrantsForSource(sourceId);
  return adminJson({ ok: true, grants });
}

export async function DELETE(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "stream_sources.revoke");
  if (gate instanceof Response) return gate;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const o = body as Record<string, unknown>;
  const sourceId = String(o.sourceId ?? "").trim();
  const userId = String(o.userId ?? "").trim();
  if (!sourceId || !userId) {
    return adminJson({ error: "sourceId and userId are required" }, { status: 400 });
  }
  const revoked = await revokeSourceFromUser(sourceId, userId);
  if (!revoked) {
    return adminJson({ error: "Grant not found" }, { status: 404 });
  }
  await disableSourcesModeIfNoGrants(userId, gate.userId);
  const grants = await listGrantsForSource(sourceId);
  return adminJson({ ok: true, grants });
}