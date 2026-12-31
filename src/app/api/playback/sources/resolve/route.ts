import { auth } from "@/auth";
import { parseCatalogPlaybackRef } from "@/lib/stream-sources/parse-catalog-ref";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveCatalogPlaybackForSession } from "@/lib/stream-sources/resolve-for-session";
import {
  assertNoSourceConfigLeak,
  toSharedPlaybackStreams,
} from "@/lib/stream-sources/shared-playback";
import { listAdminStreamSources } from "@/lib/stream-sources/store";
import { privateJson } from "@/lib/private-api";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Resolve catalog playback for admins (all sources) or users with per-source grants. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return privateJson({ error: "Unauthorized" }, { status: 401 });
  }
  const canUse = await resolveCanUseStreamSources(session);
  if (!canUse) {
    return privateJson({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return privateJson({ error: "Invalid JSON" }, { status: 400 });
  }
  const ref = parseCatalogPlaybackRef(body);
  if (!ref) {
    return privateJson({ error: "kind and imdbId are required" }, { status: 400 });
  }
  if (ref.kind === "series" && (ref.season == null || ref.episode == null)) {
    return privateJson(
      { error: "season and episode are required for series" },
      { status: 400 }
    );
  }

  const streams = await resolveCatalogPlaybackForSession(session, ref);
  const shared = toSharedPlaybackStreams(streams);
  const configs = await listAdminStreamSources();
  const forbidden = configs.flatMap((c) =>
    [c.baseUrl, c.streamUrlTemplate].filter(Boolean) as string[]
  );
  assertNoSourceConfigLeak({ streams: shared }, forbidden);

  return privateJson({ streams: shared });
}