import type { SeriesCatalogBundle, VodCatalogBundle } from "@/lib/vod-catalog-bundle";
import type { SeriesItem, VodStream } from "@/lib/xtream-types";
import type {
  XtreamSeriesColumnsV1,
  XtreamVodColumnsV1,
} from "@/lib/xtream-compact-catalog";

export type VodCacheEntry = {
  bundle: VodCatalogBundle;
  index: Record<string, number[]>;
  streamById: Map<number, VodStream>;
  vodColumns: XtreamVodColumnsV1 | null;
  at: number;
};

export type SeriesCacheEntry = {
  bundle: SeriesCatalogBundle;
  index: Record<string, number[]>;
  seriesById: Map<number, SeriesItem>;
  seriesColumns: XtreamSeriesColumnsV1 | null;
  at: number;
};