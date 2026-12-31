import { auth } from "@/auth";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { privateJson } from "@/lib/private-api";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Whether the signed-in user may use shared stream sources (admin or granted). */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const canUse = await resolveCanUseStreamSources(session);
  return privateJson({ canUse });
}