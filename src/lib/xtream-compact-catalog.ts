import type { Category, LiveStream, SeriesItem, VodStream } from "@/lib/xtream-types";
import type { SeriesCatalogBundle, VodCatalogBundle } from "@/lib/vod-catalog-bundle";
import type { SeriesCacheEntry, VodCacheEntry } from "@/lib/vod-catalog-server-cache-types";
import { parsePositiveRouteId } from "@/lib/utils";

class GrowingUtf8 {
  private buf: Uint8Array;
  private len = 0;
  private readonly enc = new TextEncoder();

  constructor(initialBytes = 256 * 1024) {
    this.buf = new Uint8Array(initialBytes);
  }

  get length(): number {
    return this.len;
  }

  bytesView(): Uint8Array {
    return this.buf.subarray(0, this.len);
  }

  append(text: string): number {
    const start = this.len;
    const bytes = this.enc.encode(text);
    this.ensure(this.len + bytes.length);
    this.buf.set(bytes, this.len);
    this.len += bytes.length;
    return start;
  }

  private ensure(need: number): void {
    if (need <= this.buf.length) return;
    let cap = this.buf.length;
    while (cap < need) cap *= 2;
    const next = new Uint8Array(cap);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  detach(): Uint8Array {
    return this.buf.subarray(0, this.len);
  }
}

type StringCol = { bytes: Uint8Array; off: Uint32Array };

function packStringCol(scratch: GrowingUtf8, values: string[], rows: number): StringCol {
  const off = new Uint32Array(rows + 1);
  for (let i = 0; i < rows; i++) {
    off[i] = scratch.length;
    scratch.append(values[i] ?? "");
  }
  off[rows] = scratch.length;
  return { bytes: scratch.bytesView(), off };
}

function utf8At(col: StringCol, row: number): string {
  const start = col.off[row]!;
  const end = col.off[row + 1]!;
  return new TextDecoder().decode(col.bytes.subarray(start, end));
}

function packStore(parts: Uint8Array[]): Buffer {
  let n = 4;
  for (const p of parts) n += 4 + p.length;
  const out = Buffer.alloc(n);
  let o = 0;
  out.writeUInt32LE(parts.length, o);
  o += 4;
  for (const p of parts) {
    out.writeUInt32LE(p.length, o);
    o += 4;
    Buffer.from(p).copy(out, o);
    o += p.length;
  }
  return out;
}

function unpackStore(store: Buffer): Uint8Array[] {
  if (store.length < 4) return [];
  const count = store.readUInt32LE(0);
  const out: Uint8Array[] = [];
  let o = 4;
  for (let i = 0; i < count; i++) {
    if (o + 4 > store.length) break;
    const len = store.readUInt32LE(o);
    o += 4;
    out.push(store.subarray(o, o + len));
    o += len;
  }
  return out;
}

function attachStringCol(store: Buffer, field: number, rows: number): StringCol {
  const parts = unpackStore(store);
  const bytes = parts[field * 2] ?? new Uint8Array();
  const offRaw = parts[field * 2 + 1] ?? new Uint8Array();
  const off = new Uint32Array(rows + 1);
  const offBuf = Buffer.from(offRaw);
  for (let i = 0; i <= rows; i++) {
    off[i] = offBuf.readUInt32LE(i * 4);
  }
  return { bytes, off };
}

export type XtreamVodColumnsV1 = {
  v: 1;
  kind: "vod";
  categories: Category[];
  countByCategoryId: Record<string, number>;
  idsByCategory: Record<string, number[]>;
  icons: string[];
  rows: number;
  store: Buffer;
  streamId: Uint32Array;
  num: Uint32Array;
  cat: Uint16Array;
  icon: Uint16Array;
  rating5: Float32Array;
  name: StringCol;
  added: StringCol;
  rating: StringCol;
  title: StringCol;
  year: StringCol;
  containerExt: StringCol;
  directSource: StringCol;
};

export type XtreamSeriesColumnsV1 = {
  v: 1;
  kind: "series";
  categories: Category[];
  countByCategoryId: Record<string, number>;
  idsByCategory: Record<string, number[]>;
  covers: string[];
  rows: number;
  store: Buffer;
  seriesId: Uint32Array;
  num: Uint32Array;
  cat: Uint16Array;
  coverIcon: Uint16Array;
  name: StringCol;
  title: StringCol;
  year: StringCol;
  rating: StringCol;
  releaseDate: StringCol;
  lastModified: StringCol;
  plot: StringCol;
  genre: StringCol;
};

export type XtreamLiveColumnsV1 = {
  v: 1;
  kind: "live";
  categories: Category[];
  countByCategoryId: Record<string, number>;
  idsByCategory: Record<string, number[]>;
  icons: string[];
  rows: number;
  store: Buffer;
  streamId: Uint32Array;
  num: Uint32Array;
  cat: Uint16Array;
  icon: Uint16Array;
  tvArchive: Uint8Array;
  name: StringCol;
  added: StringCol;
  directSource: StringCol;
  epgChannelId: StringCol;
};

function internIcons(values: string[]): { icons: string[]; indices: number[] } {
  const icons: string[] = [""];
  const lookup = new Map<string, number>([["", 0]]);
  const indices: number[] = [];
  for (const raw of values) {
    const key = raw ?? "";
    let hit = lookup.get(key);
    if (hit === undefined) {
      hit = icons.length;
      icons.push(key);
      lookup.set(key, hit);
    }
    indices.push(hit);
  }
  return { icons, indices };
}

function categoryIndex(categories: Category[], categoryId: string | number): number {
  const key = String(categoryId);
  for (let i = 0; i < categories.length; i++) {
    const cid = String(categories[i]!.category_id);
    if (cid === key || cid === String(Number(key))) return i;
  }
  return 0;
}

export function buildXtreamVodColumns(
  bundle: VodCatalogBundle
): XtreamVodColumnsV1 {
  const streams = bundle.streams ?? [];
  const rows = streams.length;
  const scratch = new GrowingUtf8();
  const names: string[] = [];
  const added: string[] = [];
  const rating: string[] = [];
  const title: string[] = [];
  const year: string[] = [];
  const containerExt: string[] = [];
  const directSource: string[] = [];
  const streamId = new Uint32Array(rows);
  const num = new Uint32Array(rows);
  const cat = new Uint16Array(rows);
  const rating5 = new Float32Array(rows);
  const iconValues = streams.map((s) => s.stream_icon ?? "");
  const { icons, indices: iconIdx } = internIcons(iconValues);
  const icon = Uint16Array.from(iconIdx);

  for (let i = 0; i < rows; i++) {
    const s = streams[i]!;
    streamId[i] = s.stream_id;
    num[i] = s.num ?? i + 1;
    cat[i] = categoryIndex(bundle.categories, s.category_id);
    rating5[i] = Number(s.rating_5based) || 0;
    names.push(s.name ?? "");
    added.push(s.added ?? "");
    rating.push(s.rating ?? "");
    title.push(s.title ?? "");
    year.push(s.year ?? "");
    containerExt.push(s.container_extension ?? "");
    directSource.push(s.direct_source ?? "");
  }

  const nameCol = packStringCol(scratch, names, rows);
  const addedCol = packStringCol(scratch, added, rows);
  const ratingCol = packStringCol(scratch, rating, rows);
  const titleCol = packStringCol(scratch, title, rows);
  const yearCol = packStringCol(scratch, year, rows);
  const containerCol = packStringCol(scratch, containerExt, rows);
  const directCol = packStringCol(scratch, directSource, rows);

  const store = packStore([
    nameCol.bytes,
    Buffer.from(nameCol.off.buffer),
    addedCol.bytes,
    Buffer.from(addedCol.off.buffer),
    ratingCol.bytes,
    Buffer.from(ratingCol.off.buffer),
    titleCol.bytes,
    Buffer.from(titleCol.off.buffer),
    yearCol.bytes,
    Buffer.from(yearCol.off.buffer),
    containerCol.bytes,
    Buffer.from(containerCol.off.buffer),
    directCol.bytes,
    Buffer.from(directCol.off.buffer),
  ]);

  return {
    v: 1,
    kind: "vod",
    categories: bundle.categories,
    countByCategoryId: bundle.countByCategoryId,
    idsByCategory: bundle.idsByCategory,
    icons,
    rows,
    store,
    streamId,
    num,
    cat,
    icon,
    rating5,
    name: nameCol,
    added: addedCol,
    rating: ratingCol,
    title: titleCol,
    year: yearCol,
    containerExt: containerCol,
    directSource: directCol,
  };
}

function hydrateVodColumns(columns: XtreamVodColumnsV1): XtreamVodColumnsV1 {
  const rows = columns.rows;
  return {
    ...columns,
    name: attachStringCol(columns.store, 0, rows),
    added: attachStringCol(columns.store, 1, rows),
    rating: attachStringCol(columns.store, 2, rows),
    title: attachStringCol(columns.store, 3, rows),
    year: attachStringCol(columns.store, 4, rows),
    containerExt: attachStringCol(columns.store, 5, rows),
    directSource: attachStringCol(columns.store, 6, rows),
  };
}

export function materializeXtreamVodStream(
  columns: XtreamVodColumnsV1,
  streamId: number
): VodStream | null {
  const cols = columns.name.off.length > 1 ? columns : hydrateVodColumns(columns);
  for (let i = 0; i < cols.rows; i++) {
    if (cols.streamId[i] !== streamId) continue;
    const catRow = cols.categories[cols.cat[i]!];
    if (!catRow) return null;
    const row: VodStream = {
      num: cols.num[i]!,
      name: utf8At(cols.name, i),
      stream_type: "movie",
      stream_id: streamId,
      stream_icon: cols.icons[cols.icon[i]!] ?? "",
      added: utf8At(cols.added, i),
      category_id: catRow.category_id,
    };
    const t = utf8At(cols.title, i);
    if (t) row.title = t;
    const y = utf8At(cols.year, i);
    if (y) row.year = y;
    const r = utf8At(cols.rating, i);
    if (r) row.rating = r;
    const r5 = cols.rating5[i]!;
    if (r5) row.rating_5based = r5;
    const ext = utf8At(cols.containerExt, i);
    if (ext) row.container_extension = ext;
    const ds = utf8At(cols.directSource, i);
    if (ds) row.direct_source = ds;
    return row;
  }
  return null;
}

export function materializeAllVodStreams(columns: XtreamVodColumnsV1): VodStream[] {
  const cols = columns.name.off.length > 1 ? columns : hydrateVodColumns(columns);
  const out: VodStream[] = [];
  for (let i = 0; i < cols.rows; i++) {
    const s = materializeXtreamVodStream(cols, cols.streamId[i]!);
    if (s) out.push(s);
  }
  return out;
}

export function buildXtreamSeriesColumns(
  bundle: SeriesCatalogBundle
): XtreamSeriesColumnsV1 {
  const streams = bundle.streams ?? [];
  const rows = streams.length;
  const scratch = new GrowingUtf8();
  const names: string[] = [];
  const titles: string[] = [];
  const years: string[] = [];
  const ratings: string[] = [];
  const releaseDates: string[] = [];
  const lastModified: string[] = [];
  const plots: string[] = [];
  const genres: string[] = [];
  const seriesId = new Uint32Array(rows);
  const num = new Uint32Array(rows);
  const cat = new Uint16Array(rows);
  const coverValues = streams.map((s) => s.cover ?? "");
  const { icons: covers, indices: coverIdx } = internIcons(coverValues);
  const coverIcon = Uint16Array.from(coverIdx);

  for (let i = 0; i < rows; i++) {
    const s = streams[i]!;
    const id = parsePositiveRouteId(s.series_id) ?? Number(s.series_id);
    seriesId[i] = id;
    num[i] = s.num ?? i + 1;
    cat[i] = categoryIndex(bundle.categories, s.category_id);
    names.push(s.name ?? "");
    titles.push(s.title ?? "");
    years.push(s.year ?? "");
    ratings.push(s.rating ?? "");
    releaseDates.push(s.releaseDate ?? s.release_date ?? "");
    lastModified.push(s.last_modified ?? "");
    plots.push(s.plot ?? "");
    genres.push(s.genre ?? "");
  }

  const nameCol = packStringCol(scratch, names, rows);
  const titleCol = packStringCol(scratch, titles, rows);
  const yearCol = packStringCol(scratch, years, rows);
  const ratingCol = packStringCol(scratch, ratings, rows);
  const releaseCol = packStringCol(scratch, releaseDates, rows);
  const modifiedCol = packStringCol(scratch, lastModified, rows);
  const plotCol = packStringCol(scratch, plots, rows);
  const genreCol = packStringCol(scratch, genres, rows);

  const store = packStore([
    nameCol.bytes,
    Buffer.from(nameCol.off.buffer),
    titleCol.bytes,
    Buffer.from(titleCol.off.buffer),
    yearCol.bytes,
    Buffer.from(yearCol.off.buffer),
    ratingCol.bytes,
    Buffer.from(ratingCol.off.buffer),
    releaseCol.bytes,
    Buffer.from(releaseCol.off.buffer),
    modifiedCol.bytes,
    Buffer.from(modifiedCol.off.buffer),
    plotCol.bytes,
    Buffer.from(plotCol.off.buffer),
    genreCol.bytes,
    Buffer.from(genreCol.off.buffer),
  ]);

  return {
    v: 1,
    kind: "series",
    categories: bundle.categories,
    countByCategoryId: bundle.countByCategoryId,
    idsByCategory: bundle.idsByCategory,
    covers,
    rows,
    store,
    seriesId,
    num,
    cat,
    coverIcon,
    name: nameCol,
    title: titleCol,
    year: yearCol,
    rating: ratingCol,
    releaseDate: releaseCol,
    lastModified: modifiedCol,
    plot: plotCol,
    genre: genreCol,
  };
}

function hydrateSeriesColumns(columns: XtreamSeriesColumnsV1): XtreamSeriesColumnsV1 {
  const rows = columns.rows;
  return {
    ...columns,
    name: attachStringCol(columns.store, 0, rows),
    title: attachStringCol(columns.store, 1, rows),
    year: attachStringCol(columns.store, 2, rows),
    rating: attachStringCol(columns.store, 3, rows),
    releaseDate: attachStringCol(columns.store, 4, rows),
    lastModified: attachStringCol(columns.store, 5, rows),
    plot: attachStringCol(columns.store, 6, rows),
    genre: attachStringCol(columns.store, 7, rows),
  };
}

export function materializeXtreamSeriesItem(
  columns: XtreamSeriesColumnsV1,
  seriesId: number
): SeriesItem | null {
  const cols =
    columns.name.off.length > 1 ? columns : hydrateSeriesColumns(columns);
  for (let i = 0; i < cols.rows; i++) {
    if (cols.seriesId[i] !== seriesId) continue;
    const catRow = cols.categories[cols.cat[i]!];
    if (!catRow) return null;
    const item: SeriesItem = {
      num: cols.num[i]!,
      name: utf8At(cols.name, i),
      series_id: seriesId,
      cover: cols.covers[cols.coverIcon[i]!] ?? "",
      category_id: catRow.category_id,
    };
    const t = utf8At(cols.title, i);
    if (t) item.title = t;
    const y = utf8At(cols.year, i);
    if (y) item.year = y;
    const r = utf8At(cols.rating, i);
    if (r) item.rating = r;
    const rd = utf8At(cols.releaseDate, i);
    if (rd) {
      item.releaseDate = rd;
      item.release_date = rd;
    }
    const lm = utf8At(cols.lastModified, i);
    if (lm) item.last_modified = lm;
    const plot = utf8At(cols.plot, i);
    if (plot) item.plot = plot;
    const genre = utf8At(cols.genre, i);
    if (genre) item.genre = genre;
    return item;
  }
  return null;
}

export function materializeAllSeriesItems(columns: XtreamSeriesColumnsV1): SeriesItem[] {
  const cols =
    columns.name.off.length > 1 ? columns : hydrateSeriesColumns(columns);
  const out: SeriesItem[] = [];
  for (let i = 0; i < cols.rows; i++) {
    const s = materializeXtreamSeriesItem(cols, cols.seriesId[i]!);
    if (s) out.push(s);
  }
  return out;
}

export function buildXtreamLiveColumns(
  categories: Category[],
  streams: LiveStream[],
  countByCategoryId: Record<string, number>,
  idsByCategory: Record<string, number[]>
): XtreamLiveColumnsV1 {
  const rows = streams.length;
  const scratch = new GrowingUtf8();
  const names: string[] = [];
  const added: string[] = [];
  const directSource: string[] = [];
  const epgIds: string[] = [];
  const streamId = new Uint32Array(rows);
  const num = new Uint32Array(rows);
  const cat = new Uint16Array(rows);
  const tvArchive = new Uint8Array(rows);
  const iconValues = streams.map((s) => s.stream_icon ?? "");
  const { icons, indices: iconIdx } = internIcons(iconValues);
  const icon = Uint16Array.from(iconIdx);

  for (let i = 0; i < rows; i++) {
    const s = streams[i]!;
    streamId[i] = s.stream_id;
    num[i] = s.num ?? i + 1;
    cat[i] = categoryIndex(categories, s.category_id);
    tvArchive[i] = s.tv_archive === 1 || s.tv_archive === "1" ? 1 : 0;
    names.push(s.name ?? "");
    added.push(s.added ?? "");
    directSource.push(s.direct_source ?? "");
    epgIds.push(s.epg_channel_id ?? "");
  }

  const nameCol = packStringCol(scratch, names, rows);
  const addedCol = packStringCol(scratch, added, rows);
  const directCol = packStringCol(scratch, directSource, rows);
  const epgCol = packStringCol(scratch, epgIds, rows);

  const store = packStore([
    nameCol.bytes,
    Buffer.from(nameCol.off.buffer),
    addedCol.bytes,
    Buffer.from(addedCol.off.buffer),
    directCol.bytes,
    Buffer.from(directCol.off.buffer),
    epgCol.bytes,
    Buffer.from(epgCol.off.buffer),
  ]);

  return {
    v: 1,
    kind: "live",
    categories,
    countByCategoryId,
    idsByCategory,
    icons,
    rows,
    store,
    streamId,
    num,
    cat,
    icon,
    tvArchive,
    name: nameCol,
    added: addedCol,
    directSource: directCol,
    epgChannelId: epgCol,
  };
}

function hydrateLiveColumns(columns: XtreamLiveColumnsV1): XtreamLiveColumnsV1 {
  const rows = columns.rows;
  return {
    ...columns,
    name: attachStringCol(columns.store, 0, rows),
    added: attachStringCol(columns.store, 1, rows),
    directSource: attachStringCol(columns.store, 2, rows),
    epgChannelId: attachStringCol(columns.store, 3, rows),
  };
}

export function materializeXtreamLiveStream(
  columns: XtreamLiveColumnsV1,
  streamId: number
): LiveStream | null {
  const cols =
    columns.name.off.length > 1 ? columns : hydrateLiveColumns(columns);
  for (let i = 0; i < cols.rows; i++) {
    if (cols.streamId[i] !== streamId) continue;
    const catRow = cols.categories[cols.cat[i]!];
    if (!catRow) return null;
    const row: LiveStream = {
      num: cols.num[i]!,
      name: utf8At(cols.name, i),
      stream_type: "live",
      stream_id: streamId,
      stream_icon: cols.icons[cols.icon[i]!] ?? "",
      added: utf8At(cols.added, i),
      category_id: catRow.category_id,
      tv_archive: cols.tvArchive[i] ? 1 : 0,
    };
    const ds = utf8At(cols.directSource, i);
    if (ds) row.direct_source = ds;
    const epg = utf8At(cols.epgChannelId, i);
    if (epg) row.epg_channel_id = epg;
    return row;
  }
  return null;
}

export function materializeAllLiveStreams(columns: XtreamLiveColumnsV1): LiveStream[] {
  const cols =
    columns.name.off.length > 1 ? columns : hydrateLiveColumns(columns);
  const out: LiveStream[] = [];
  for (let i = 0; i < cols.rows; i++) {
    const s = materializeXtreamLiveStream(cols, cols.streamId[i]!);
    if (s) out.push(s);
  }
  return out;
}

export function xtreamVodColumnsByteLength(columns: XtreamVodColumnsV1): number {
  return (
    columns.store.length +
    columns.streamId.byteLength +
    columns.streamId.length * 32
  );
}

export function xtreamSeriesColumnsByteLength(columns: XtreamSeriesColumnsV1): number {
  return columns.store.length + columns.seriesId.byteLength + columns.rows * 28;
}

export function xtreamLiveColumnsByteLength(columns: XtreamLiveColumnsV1): number {
  return columns.store.length + columns.streamId.byteLength + columns.rows * 32;
}

export function vodSeriesCatalogCacheEntryBytes(
  entry: VodCacheEntry | SeriesCacheEntry
): number {
  if ("vodColumns" in entry && entry.vodColumns) {
    return xtreamVodColumnsByteLength(entry.vodColumns);
  }
  if ("seriesColumns" in entry && entry.seriesColumns) {
    return xtreamSeriesColumnsByteLength(entry.seriesColumns);
  }
  const streams =
    "bundle" in entry
      ? (entry.bundle.streams?.length ?? 0)
      : 0;
  return streams * 400;
}

export function vodStreamLookup(columns: XtreamVodColumnsV1): Map<number, VodStream> {
  return {
    get(streamId: number) {
      return materializeXtreamVodStream(columns, streamId) ?? undefined;
    },
  } as unknown as Map<number, VodStream>;
}

export function seriesItemLookup(
  columns: XtreamSeriesColumnsV1
): Map<number, SeriesItem> {
  return {
    get(seriesId: number) {
      return materializeXtreamSeriesItem(columns, seriesId) ?? undefined;
    },
  } as unknown as Map<number, SeriesItem>;
}

export function vodCatalogBundleView(entry: VodCacheEntry): VodCatalogBundle {
  if (entry.vodColumns) {
    return {
      categories: entry.vodColumns.categories,
      countByCategoryId: entry.vodColumns.countByCategoryId,
      idsByCategory: entry.index,
      streams: [],
    };
  }
  return { ...entry.bundle, idsByCategory: entry.index, streams: entry.bundle.streams ?? [] };
}

export function vodCatalogBundleFull(entry: VodCacheEntry): VodCatalogBundle {
  if (entry.vodColumns) {
    return {
      categories: entry.vodColumns.categories,
      countByCategoryId: entry.vodColumns.countByCategoryId,
      idsByCategory: entry.index,
      streams: materializeAllVodStreams(entry.vodColumns),
    };
  }
  return { ...entry.bundle, idsByCategory: entry.index };
}

export function seriesCatalogBundleFull(entry: SeriesCacheEntry): SeriesCatalogBundle {
  if (entry.seriesColumns) {
    return {
      categories: entry.seriesColumns.categories,
      countByCategoryId: entry.seriesColumns.countByCategoryId,
      idsByCategory: entry.index,
      streams: materializeAllSeriesItems(entry.seriesColumns),
    };
  }
  return { ...entry.bundle, idsByCategory: entry.index };
}