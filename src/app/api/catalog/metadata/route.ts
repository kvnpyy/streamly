import { auth } from "@/auth";
import { resolveVodCatalogMetadata } from "@/lib/vod-metadata/resolve-server";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseKind(raw: string | null): VodCatalogKind | null {
  if (raw === "movie" || raw === "series") return raw;
  return null;
}

/**
 * Enrich a playlist VOD row with catalog metadata (TMDB when TMDB_API_TOKEN is set, else Cinemeta).
 * GET /api/catalog/metadata?kind=movie&title=&year=&imdbId=&tmdbId=&resumeSeason=&resumeEpisode=
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const sp = req.nextUrl.searchParams;
  const kind = parseKind(sp.get("kind"));
  const title = sp.get("title")?.trim() ?? "";
  const imdbIdParam = sp.get("imdbId")?.trim() ?? "";
  if (!kind || (!title && !imdbIdParam)) {
    return NextResponse.json(
      { error: "kind and title or imdbId are required" },
      { status: 400 }
    );
  }

  const year = sp.get("year")?.trim() || null;
  const imdbId = sp.get("imdbId")?.trim() || null;
  const tmdbId = sp.get("tmdbId")?.trim() || null;
  const resumeSeason = Number(sp.get("resumeSeason"));
  const resumeEpisode = Number(sp.get("resumeEpisode"));

  try {
    const meta = await resolveVodCatalogMetadata({
      kind,
      title,
      year,
      imdbId,
      tmdbId,
      resumeSeason: Number.isFinite(resumeSeason) ? resumeSeason : null,
      resumeEpisode: Number.isFinite(resumeEpisode) ? resumeEpisode : null,
    });
    return NextResponse.json(meta, {
      headers: {
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Lookup failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}