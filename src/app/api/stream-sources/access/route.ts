import { auth } from "@/auth";
import { resolveStreamSourcesAccess } from "@/lib/stream-sources/access-resolve";
import { privateJson } from "@/lib/private-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Whether the signed-in user may use shared stream sources (admin or granted). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const access = await resolveStreamSourcesAccess(session);
  return privateJson(access);
}