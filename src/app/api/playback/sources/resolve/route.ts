import { auth } from "@/auth";
import { parseCatalogPlaybackRef } from "@/lib/stream-sources/parse-catalog-ref";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSharedPlayback } from "@/lib/stream-sources/playback-resolve";
import { assertNoSourceConfigLeak } from "@/lib/stream-sources/shared-playback";
import { listAdminStreamSources } from "@/lib/stream-sources/store";
import { listVideoProviders } from "@/lib/video-providers/store";
import { templateLeakNeedles } from "@/lib/video-providers/template";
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

  const o = body as Record<string, unknown>;
  const result = await resolveSharedPlayback(session, req, ref, o);
  const configs = await listAdminStreamSources();
  const videoConfigs = await listVideoProviders();
  const forbidden = [
    ...configs.flatMap((c) =>
      [
        c.baseUrl,
        c.streamUrlTemplate,
        c.embedMovieUrlTemplate,
        c.embedTvUrlTemplate,
      ].filter(Boolean) as string[]
    ),
    ...templateLeakNeedles(
      videoConfigs.flatMap((c) => [c.baseUrlTemplate, c.tvUrlTemplate])
    ),
  ];
  if (!result.ok) {
    return privateJson(
      { unavailable: true, message: result.message },
      { status: 404 }
    );
  }
  assertNoSourceConfigLeak({ streams: result.streams }, forbidden);
  return privateJson({
    streams: result.streams,
    usedIptvFallback: result.usedIptvFallback === true,
  });
}