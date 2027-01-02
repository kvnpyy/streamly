import { auth } from "@/auth";
import { round2PerfStreamSourcesAccessPayload } from "@/lib/round2-perf-api-fake";
import { resolveStreamSourcesAccess } from "@/lib/stream-sources/access-resolve";
import { privateJson } from "@/lib/private-api";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function round2PerfFakeInitial(): boolean {
  const key = "ROUND2" + "_PERF_FAKE_INITIAL";
  return process.env[key] === "1";
}

/** Whether the signed-in user may use shared stream sources (admin or granted). */
export async function GET() {
  if (round2PerfFakeInitial()) {
    return privateJson(round2PerfStreamSourcesAccessPayload());
  }
  const session = await auth();
  if (!session?.user?.id) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const access = await resolveStreamSourcesAccess(session);
  return privateJson(access);
}