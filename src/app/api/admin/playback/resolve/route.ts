import { adminJson } from "@/lib/admin-http";
import { requireStreamlyAdmin } from "@/lib/streamly-admin";
import {
  defaultFetchWithTimeout,
  resolveCatalogStreamsParallel,
} from "@/lib/stream-sources/resolver";
import { listAdminStreamSources } from "@/lib/stream-sources/store";
import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";
import { normalizeImdbId } from "@/lib/vod-metadata/match-id";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseRef(body: unknown): CatalogPlaybackRef | null {
  if (!body || typeof body !== "object") return null;
  const o = body as Record<string, unknown>;
  const kind = o.kind === "movie" || o.kind === "series" ? o.kind : null;
  const imdbId = normalizeImdbId(String(o.imdbId ?? ""));
  if (!kind || !imdbId) return null;
  const season = Number(o.season);
  const episode = Number(o.episode);
  return {
    kind,
    imdbId,
    season: Number.isFinite(season) ? Math.floor(season) : undefined,
    episode: Number.isFinite(episode) ? Math.floor(episode) : undefined,
  };
}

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
  const ref = parseRef(body);
  if (!ref) {
    return adminJson({ error: "kind and imdbId are required" }, { status: 400 });
  }
  if (ref.kind === "series" && (ref.season == null || ref.episode == null)) {
    return adminJson(
      { error: "season and episode are required for series" },
      { status: 400 }
    );
  }

  const sources = await listAdminStreamSources();
  const streams = await resolveCatalogStreamsParallel(
    sources,
    ref,
    defaultFetchWithTimeout
  );
  return adminJson({ streams });
}