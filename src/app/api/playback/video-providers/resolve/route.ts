import { auth } from "@/auth";
import { parseCatalogPlaybackRef } from "@/lib/stream-sources/parse-catalog-ref";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { assertNoSourceConfigLeak } from "@/lib/stream-sources/shared-playback";
import { privateJson } from "@/lib/private-api";
import { resolveVideoProvidersForCatalog } from "@/lib/video-providers/resolve";
import { listVideoProviders } from "@/lib/video-providers/store";
import { templateLeakNeedles } from "@/lib/video-providers/template";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Ranked video provider URLs for catalog playback (no upstream probes at resolve time). */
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
  const tmdbId = String(o.tmdbId ?? o.mediaId ?? "").trim() || undefined;
  const mediaId = String(o.mediaId ?? o.tmdbId ?? "").trim() || undefined;

  const streams = await resolveVideoProvidersForCatalog(ref, { tmdbId, mediaId });
  const configs = await listVideoProviders();
  const forbidden = templateLeakNeedles(
    configs.flatMap((c) => [c.baseUrlTemplate, c.tvUrlTemplate])
  );
  assertNoSourceConfigLeak({ streams }, forbidden);

  return privateJson({
    streams: streams.map((s) => ({
      providerId: s.providerId,
      kind: s.kind,
      url: s.url,
      providerName: s.providerName,
    })),
  });
}