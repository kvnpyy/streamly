import { auth } from "@/auth";
import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import { parseCatalogPlaybackRef } from "@/lib/stream-sources/parse-catalog-ref";
import { resolveSharedPlayback } from "@/lib/stream-sources/playback-resolve";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Admin-only multi-source resolve for catalog titles (Stremio-style addons). */
export async function POST(req: NextRequest) {
  const gate = await requireStreamlyAdmin();
  if (gate instanceof Response) return gate;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return adminJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const ref = parseCatalogPlaybackRef(body);
  if (!ref) {
    return adminJson({ error: "kind and imdbId are required" }, { status: 400 });
  }
  if (ref.kind === "series" && (ref.season == null || ref.episode == null)) {
    return adminJson(
      { error: "season and episode are required for series" },
      { status: 400 }
    );
  }

  const session = await auth();
  if (!session?.user?.id) {
    return adminJson({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await resolveSharedPlayback(
    session,
    req,
    ref,
    body as Record<string, unknown>
  );
  if (!result.ok) {
    return adminJson(
      { unavailable: true, message: result.message, reason: result.reason },
      { status: 404 }
    );
  }
  return adminJson({
    streams: result.streams,
    usedIptvFallback: result.usedIptvFallback === true,
  });
}
