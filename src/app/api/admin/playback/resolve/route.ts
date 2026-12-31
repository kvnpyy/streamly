import { auth } from "@/auth";
import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import { parseCatalogPlaybackRef } from "@/lib/stream-sources/parse-catalog-ref";
import { resolveCatalogPlaybackForSession } from "@/lib/stream-sources/resolve-for-session";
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
  const streams = await resolveCatalogPlaybackForSession(session, ref);
  return adminJson({ streams });
}