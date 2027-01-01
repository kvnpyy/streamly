import { auth } from "@/auth";
import { adminJson } from "@/lib/admin-http";
import { resolveStreamlyAdminFromDb } from "@/lib/streamly-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Whether the signed-in user may open the Admin Panel (UI gating only). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return adminJson({ error: "Unauthorized" }, { status: 401 });
  }
  const admin = await resolveStreamlyAdminFromDb(session);
  return adminJson({ ok: true, admin: Boolean(admin) });
}