import { searchCatalogSources } from "@/lib/stream-sources/catalog-browse";
import { requireCatalogSourcesSession } from "@/lib/stream-sources/require-catalog-access";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { privateJson } from "@/lib/private-api";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseKind(raw: string | null): VodCatalogKind | null {
  if (raw === "movie" || raw === "series") return raw;
  return null;
}

export async function GET(req: NextRequest) {
  const gate = await requireCatalogSourcesSession();
  if (gate instanceof Response) return gate;
  const kind = parseKind(req.nextUrl.searchParams.get("kind"));
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!kind || q.length < 2) {
    return privateJson({ error: "kind and q (2+ chars) are required" }, { status: 400 });
  }
  const items = await searchCatalogSources(kind, q);
  return privateJson({ items });
}