import { getDb } from "@/db";
import { users } from "@/db/schema";
import { adminJson } from "@/lib/admin-http";
import { userHasAnyStreamSourceGrant } from "@/lib/stream-sources/grants";
import {
  readSourcesModeEnabled,
  setSourcesModeForUser,
} from "@/lib/stream-sources/mode";
import { resolveStreamlyAdminFromDb } from "@/lib/streamly-admin-resolve";
import { requireStreamlyAdmin, requireStreamlyAdminMutation } from "@/lib/streamly-admin";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;
  const userId = req.nextUrl.searchParams.get("userId")?.trim() ?? "";
  if (!userId) {
    return adminJson({ error: "userId is required" }, { status: 400 });
  }
  const enabled = await readSourcesModeEnabled(userId);
  return adminJson({ userId, sourcesMode: enabled });
}

export async function PUT(req: NextRequest) {
  const gate = await requireStreamlyAdminMutation(req, "stream_sources.user_mode");
  if (gate instanceof Response) return gate;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const o = body as Record<string, unknown>;
  const userId = String(o.userId ?? "").trim();
  const enabled = Boolean(o.enabled);
  if (!userId) {
    return adminJson({ error: "userId is required" }, { status: 400 });
  }

  const row = await getDb()
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .get();
  if (!row) {
    return adminJson({ error: "Unknown user" }, { status: 404 });
  }

  const isAdminUser = Boolean(
    await resolveStreamlyAdminFromDb({
      user: { id: userId, email: row.email },
      expires: new Date(Date.now() + 86_400_000).toISOString(),
    })
  );
  const hasGrant = await userHasAnyStreamSourceGrant(userId);
  if (!isAdminUser && !hasGrant) {
    return adminJson(
      { error: "User needs at least one source grant before Sources mode." },
      { status: 400 }
    );
  }

  await setSourcesModeForUser({
    userId,
    enabled,
    enabledByUserId: gate.userId,
  });
  return adminJson({ ok: true, userId, sourcesMode: enabled });
}