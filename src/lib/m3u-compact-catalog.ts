import type { Category, LiveStream } from "@/lib/xtream-types";
import { resolveM3uDirectSource } from "@/lib/m3u-direct-source";
import {
  packM3uColumnStore,
  attachColumnStoreViews,
} from "@/lib/m3u-column-binary";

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

  appendSlice(source: Uint8Array, start: number, end: number): number {
    const startPos = this.len;
    const n = Math.max(0, end - start);
    if (n === 0) return startPos;
    this.ensure(this.len + n);
    this.buf.set(source.subarray(start, end), this.len);
    this.len += n;
    return startPos;
  }

  appendBytes(prefix: Uint8Array, text: string): number {
    const start = this.len;
    const bytes = this.enc.encode(text);
    this.ensure(this.len + prefix.length + bytes.length);
    this.buf.set(prefix, this.len);
    this.buf.set(bytes, this.len + prefix.length);
    this.len += prefix.length + bytes.length;
    return start;
  }

  sliceUtf8(start: number, end: number): string {
    return new TextDecoder().decode(this.buf.subarray(start, end));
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

export type M3uCatalogColumnsV1 = {
  v: 2;
  m3uStreamUrlPrefix: string;
  categories: Category[];
  countByCategoryId: Record<string, number>;
  icons: string[];
  tvgIds: string[];
  tvgCountries: string[];
  /** Single packed blob: names, paths, offsets, cat, icon, tvgId, tvgCountry. */
  store: Buffer;
  names: Uint8Array;
  paths: Uint8Array;
  nameOff: Uint32Array;
  pathOff: Uint32Array;
  cat: Uint16Array;
  icon: Uint16Array;
  tvgId: Uint16Array;
  tvgCountry: Uint16Array;
};

export type M3uCatalogBuildScratch = {
  icons: string[];
  iconLookup: Map<string, number>;
  tvgIds: string[];
  tvgIdLookup: Map<string, number>;
  tvgCountries: string[];
  tvgCountryLookup: Map<string, number>;
  namesUtf8: GrowingUtf8;
  nameOff: number[];
  pathPrefix: string;
  pathPrefixBytes: Uint8Array;
  pathsUtf8: GrowingUtf8;
  pathOff: number[];
  cat: number[];
  icon: number[];
  tvgId: number[];
  tvgCountry: number[];
};

export function createM3uCatalogBuildScratch(
  expectedStreams = 0
): M3uCatalogBuildScratch {
  const n = expectedStreams > 0 ? expectedStreams : 0;
  const nameCap =
    n > 0 ? Math.max(256 * 1024, Math.ceil(n * 40)) : 256 * 1024;
  const pathCap =
    n > 0 ? Math.max(256 * 1024, Math.ceil(n * 72)) : 256 * 1024;
  return {
    icons: [""],
    iconLookup: new Map([["", 0]]),
    tvgIds: [""],
    tvgIdLookup: new Map([["", 0]]),
    tvgCountries: [""],
    tvgCountryLookup: new Map([["", 0]]),
    namesUtf8: new GrowingUtf8(nameCap),
    nameOff: [],
    pathPrefix: "",
    pathPrefixBytes: new Uint8Array(0),
    pathsUtf8: new GrowingUtf8(pathCap),
    pathOff: [],
    cat: n > 0 ? new Array(n) : [],
    icon: n > 0 ? new Array(n) : [],
    tvgId: n > 0 ? new Array(n) : [],
    tvgCountry: n > 0 ? new Array(n) : [],
  };
}

function widenM3uPathSuffixes(scratch: M3uCatalogBuildScratch, dropped: string): void {
  const n = scratch.pathOff.length;
  if (n === 0) return;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const start = scratch.pathOff[i]!;
    const end =
      i + 1 < n ? scratch.pathOff[i + 1]! : scratch.pathsUtf8.length;
    parts.push(dropped + scratch.pathsUtf8.sliceUtf8(start, end));
  }
  scratch.pathsUtf8 = new GrowingUtf8();
  const nextOff: number[] = [];
  for (const part of parts) {
    nextOff.push(scratch.pathsUtf8.append(part));
  }
  scratch.pathOff = nextOff;
}

function utf8DecodeTrim(buf: Uint8Array, start: number, end: number): string {
  while (start < end && (buf[start]! <= 0x20 || buf[start] === 0x7f)) start += 1;
  while (end > start && (buf[end - 1]! <= 0x20 || buf[end - 1] === 0x7f)) end -= 1;
  if (start >= end) return "";
  return new TextDecoder().decode(buf.subarray(start, end));
}

function bytesStartsWith(
  buf: Uint8Array,
  start: number,
  end: number,
  prefix: Uint8Array
): boolean {
  const n = prefix.length;
  if (end - start < n) return false;
  for (let i = 0; i < n; i++) {
    if (buf[start + i] !== prefix[i]) return false;
  }
  return true;
}

function trimWsRange(
  buf: Uint8Array,
  start: number,
  end: number
): { start: number; end: number } {
  while (start < end && (buf[start]! <= 0x20 || buf[start] === 0x7f)) start += 1;
  while (end > start && (buf[end - 1]! <= 0x20 || buf[end - 1] === 0x7f)) {
    end -= 1;
  }
  return { start, end };
}

export function pushM3uPathUrlBytes(
  scratch: M3uCatalogBuildScratch,
  buf: Uint8Array,
  start: number,
  end: number
): void {
  const trimmed = trimWsRange(buf, start, end);
  start = trimmed.start;
  end = trimmed.end;
  if (scratch.pathOff.length === 0) {
    scratch.pathPrefix = utf8DecodeTrim(buf, start, end);
    scratch.pathPrefixBytes = new Uint8Array(buf.subarray(start, end));
    scratch.pathOff.push(0);
    scratch.pathsUtf8.append("");
    return;
  }
  let prefix = scratch.pathPrefix;
  let prefixBytes = scratch.pathPrefixBytes;
  while (
    prefixBytes.length > 0 &&
    !bytesStartsWith(buf, start, end, prefixBytes)
  ) {
    const dropped = prefix.slice(-1);
    prefix = prefix.slice(0, -1);
    widenM3uPathSuffixes(scratch, dropped);
    prefixBytes = new TextEncoder().encode(prefix);
  }
  scratch.pathPrefix = prefix;
  scratch.pathPrefixBytes = prefixBytes;
  scratch.pathOff.push(scratch.pathsUtf8.length);
  scratch.pathsUtf8.appendSlice(buf, start + prefixBytes.length, end);
}

export function pushM3uPathUrl(scratch: M3uCatalogBuildScratch, fullUrl: string): void {
  if (scratch.pathOff.length === 0) {
    scratch.pathPrefix = fullUrl;
    scratch.pathOff.push(0);
    scratch.pathsUtf8.append("");
    return;
  }
  let prefix = scratch.pathPrefix;
  while (prefix && !fullUrl.startsWith(prefix)) {
    const dropped = prefix.slice(-1);
    prefix = prefix.slice(0, -1);
    widenM3uPathSuffixes(scratch, dropped);
  }
  scratch.pathPrefix = prefix;
  scratch.pathOff.push(scratch.pathsUtf8.length);
  scratch.pathsUtf8.append(fullUrl.slice(prefix.length));
}

export function internM3uIconFromBytes(
  scratch: M3uCatalogBuildScratch,
  buf: Uint8Array,
  start: number,
  end: number
): number {
  if (start >= end) return 0;
  return internM3uIcon(scratch, utf8DecodeTrim(buf, start, end));
}

export function internM3uIcon(scratch: M3uCatalogBuildScratch, raw: string): number {
  const trimmed = raw.trim();
  const key = trimmed || "";
  let hit = scratch.iconLookup.get(key);
  if (hit !== undefined) return hit;
  hit = scratch.icons.length;
  scratch.icons.push(key);
  scratch.iconLookup.set(key, hit);
  return hit;
}

function internM3uPoolIndex(
  pool: string[],
  lookup: Map<string, number>,
  raw: string
): number {
  const key = raw.trim() || "";
  let hit = lookup.get(key);
  if (hit !== undefined) return hit;
  hit = pool.length;
  pool.push(key);
  lookup.set(key, hit);
  return hit;
}

export function internM3uTvgId(scratch: M3uCatalogBuildScratch, raw: string): number {
  return internM3uPoolIndex(scratch.tvgIds, scratch.tvgIdLookup, raw);
}

export function internM3uTvgCountry(
  scratch: M3uCatalogBuildScratch,
  raw: string
): number {
  return internM3uPoolIndex(scratch.tvgCountries, scratch.tvgCountryLookup, raw);
}

export function internM3uTvgIdFromBytes(
  scratch: M3uCatalogBuildScratch,
  buf: Uint8Array,
  start: number,
  end: number
): number {
  if (start >= end) return 0;
  return internM3uTvgId(scratch, utf8DecodeTrim(buf, start, end));
}

export function internM3uTvgCountryFromBytes(
  scratch: M3uCatalogBuildScratch,
  buf: Uint8Array,
  start: number,
  end: number
): number {
  if (start >= end) return 0;
  return internM3uTvgCountry(scratch, utf8DecodeTrim(buf, start, end));
}

export function pushM3uCatalogRowBytes(
  scratch: M3uCatalogBuildScratch,
  row: {
    nameBuf: Uint8Array;
    nameStart: number;
    nameEnd: number;
    nameLiteral: Uint8Array | null;
    urlBuf: Uint8Array;
    urlStart: number;
    urlEnd: number;
    categoryIndex: number;
    iconIndex: number;
    tvgIdIndex: number;
    tvgCountryIndex: number;
  },
  writeIndex?: number
): void {
  scratch.nameOff.push(scratch.namesUtf8.length);
  if (row.nameLiteral) {
    scratch.namesUtf8.appendSlice(row.nameLiteral, 0, row.nameLiteral.length);
  } else {
    scratch.namesUtf8.appendSlice(row.nameBuf, row.nameStart, row.nameEnd);
  }
  pushM3uPathUrlBytes(scratch, row.urlBuf, row.urlStart, row.urlEnd);
  if (writeIndex !== undefined) {
    scratch.cat[writeIndex] = row.categoryIndex;
    scratch.icon[writeIndex] = row.iconIndex;
    scratch.tvgId[writeIndex] = row.tvgIdIndex;
    scratch.tvgCountry[writeIndex] = row.tvgCountryIndex;
  } else {
    scratch.cat.push(row.categoryIndex);
    scratch.icon.push(row.iconIndex);
    scratch.tvgId.push(row.tvgIdIndex);
    scratch.tvgCountry.push(row.tvgCountryIndex);
  }
}

export function pushM3uCatalogRow(
  scratch: M3uCatalogBuildScratch,
  row: {
    name: string;
    path: string;
    categoryIndex: number;
    iconIndex: number;
    tvgIdIndex?: number;
    tvgCountryIndex?: number;
  },
  writeIndex?: number
): void {
  const tvgIdIndex = row.tvgIdIndex ?? 0;
  const tvgCountryIndex = row.tvgCountryIndex ?? 0;
  if (writeIndex !== undefined) {
    scratch.nameOff.push(scratch.namesUtf8.length);
    scratch.namesUtf8.append(row.name);
    pushM3uPathUrl(scratch, row.path);
    scratch.cat[writeIndex] = row.categoryIndex;
    scratch.icon[writeIndex] = row.iconIndex;
    scratch.tvgId[writeIndex] = tvgIdIndex;
    scratch.tvgCountry[writeIndex] = tvgCountryIndex;
    return;
  }
  scratch.nameOff.push(scratch.namesUtf8.length);
  scratch.namesUtf8.append(row.name);
  pushM3uPathUrl(scratch, row.path);
  scratch.cat.push(row.categoryIndex);
  scratch.icon.push(row.iconIndex);
  scratch.tvgId.push(tvgIdIndex);
  scratch.tvgCountry.push(tvgCountryIndex);
}

function utf8At(col: Uint8Array, off: Uint32Array, row: number): string {
  const start = off[row]!;
  const end = off[row + 1]!;
  return new TextDecoder().decode(col.subarray(start, end));
}

export function compressM3uPathColumn(paths: string[]): string {
  if (paths.length < 2) return "";
  let prefix = paths[0] ?? "";
  if (!prefix.startsWith("http")) return "";
  for (let i = 1; i < paths.length; i++) {
    const url = paths[i] ?? "";
    while (prefix && !url.startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
    }
    if (!prefix) return "";
  }
  if (prefix.length < 20) return "";
  for (let i = 0; i < paths.length; i++) {
    paths[i] = (paths[i] ?? "").slice(prefix.length);
  }
  return prefix;
}

export function m3uCatalogStreamCount(columns: M3uCatalogColumnsV1): number {
  return Math.max(0, columns.nameOff.length - 1);
}

export function m3uNameAt(columns: M3uCatalogColumnsV1, row: number): string {
  return utf8At(columns.names, columns.nameOff, row);
}

export function m3uPathAt(columns: M3uCatalogColumnsV1, row: number): string {
  return utf8At(columns.paths, columns.pathOff, row);
}

/** Scan category column — avoids retaining a full id index in memory for plain M3U. */
export function lookupM3uStreamIdsForCategory(
  columns: M3uCatalogColumnsV1,
  categoryId: string
): number[] {
  const key = String(categoryId);
  let catRow = -1;
  for (let i = 0; i < columns.categories.length; i++) {
    const cid = String(columns.categories[i]!.category_id);
    if (cid === key || cid === String(Number(key))) {
      catRow = i;
      break;
    }
  }
  if (catRow < 0) return [];
  const out: number[] = [];
  const n = m3uCatalogStreamCount(columns);
  for (let i = 0; i < n; i++) {
    if (columns.cat[i] === catRow) out.push(i + 1);
  }
  return out;
}

export function buildM3uStreamIndex(
  columns: M3uCatalogColumnsV1
): Record<string, number[]> {
  const index: Record<string, number[]> = {};
  const n = m3uCatalogStreamCount(columns);
  for (let i = 0; i < n; i++) {
    const cat = columns.categories[columns.cat[i]!];
    if (!cat) continue;
    const catId = String(cat.category_id);
    const bucket = index[catId];
    const streamId = i + 1;
    if (bucket) bucket.push(streamId);
    else index[catId] = [streamId];
  }
  return index;
}

export function finalizeM3uCatalogColumns(
  columns: Pick<M3uCatalogColumnsV1, "categories" | "countByCategoryId">,
  scratch: M3uCatalogBuildScratch
): M3uCatalogColumnsV1 {
  scratch.iconLookup.clear();
  const n = scratch.cat.length;
  const names = scratch.namesUtf8.bytesView();
  const nameOff = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) {
    nameOff[i] = scratch.nameOff[i] ?? names.length;
  }
  nameOff[n] = names.length;

  const rawPrefix = scratch.pathPrefix;
  let prefix = rawPrefix;
  let paths = scratch.pathsUtf8.bytesView();

  const pathOff = new Uint32Array(n + 1);
  let pathOffOut = pathOff;

  if (rawPrefix.length < 20 && n > 0) {
    prefix = "";
    const prefixBytes = new TextEncoder().encode(rawPrefix);
    const expanded = new GrowingUtf8();
    const fullOff = new Uint32Array(n + 1);
    for (let i = 0; i < n; i++) {
      fullOff[i] = expanded.length;
      const start = scratch.pathOff[i]!;
      const end = i + 1 < n ? scratch.pathOff[i + 1]! : paths.length;
      expanded.appendBytes(prefixBytes, new TextDecoder().decode(paths.subarray(start, end)));
    }
    fullOff[n] = expanded.length;
    paths = expanded.detach();
    pathOffOut = fullOff;
  } else {
    for (let i = 0; i < n; i++) {
      pathOff[i] = scratch.pathOff[i] ?? paths.length;
    }
    pathOff[n] = paths.length;
  }

  const cat = Uint16Array.from(scratch.cat);
  const icon = Uint16Array.from(scratch.icon);
  const tvgId = Uint16Array.from(scratch.tvgId);
  const tvgCountry = Uint16Array.from(scratch.tvgCountry);
  const store = packM3uColumnStore({
    names,
    paths,
    nameOff,
    pathOff: pathOffOut,
    cat,
    icon,
    tvgId,
    tvgCountry,
  });
  scratch.namesUtf8 = new GrowingUtf8();
  scratch.pathsUtf8 = new GrowingUtf8();

  return attachColumnStoreViews({
    v: 2,
    m3uStreamUrlPrefix: prefix,
    categories: columns.categories,
    countByCategoryId: columns.countByCategoryId,
    icons: scratch.icons,
    tvgIds: scratch.tvgIds,
    tvgCountries: scratch.tvgCountries,
    store,
  });
}

export function materializeM3uLiveStream(
  columns: M3uCatalogColumnsV1,
  streamId: number
): LiveStream | null {
  const i = streamId - 1;
  if (i < 0 || i >= m3uCatalogStreamCount(columns)) return null;
  const catRow = columns.categories[columns.cat[i]!];
  if (!catRow) return null;
  const tvgIdStr = columns.tvgIds[columns.tvgId[i]!] ?? "";
  const tvgCountryStr = columns.tvgCountries[columns.tvgCountry[i]!] ?? "";
  return {
    num: streamId,
    name: m3uNameAt(columns, i),
    stream_type: "live",
    stream_id: streamId,
    stream_icon: columns.icons[columns.icon[i]!] ?? "",
    epg_channel_id: tvgIdStr || undefined,
    m3u_tvg_country: tvgCountryStr || undefined,
    added: "",
    category_id: catRow.category_id,
    tv_archive: 0,
    direct_source: resolveM3uDirectSource(
      m3uPathAt(columns, i),
      columns.m3uStreamUrlPrefix
    ),
  };
}

export function materializeM3uLiveStreams(
  columns: M3uCatalogColumnsV1,
  streamIds: number[],
  limit: number
): LiveStream[] {
  const out: LiveStream[] = [];
  for (let j = 0; j < streamIds.length && out.length < limit; j++) {
    const row = materializeM3uLiveStream(columns, streamIds[j]!);
    if (row) out.push(row);
  }
  return out;
}

export function estimateM3uColumnsBytesPerStream(
  columns: M3uCatalogColumnsV1
): number {
  const n = m3uCatalogStreamCount(columns);
  if (n === 0) return 0;
  return columns.store.length / n;
}

/** Legacy size estimate for tests comparing against JSON-era caps. */
export function m3uColumnsToJson(columns: M3uCatalogColumnsV1): string {
  return JSON.stringify({
    storeBytes: columns.store.length,
    streams: m3uCatalogStreamCount(columns),
    prefix: columns.m3uStreamUrlPrefix,
  });
}

type LegacyM3uColumnsJson = {
  v: number;
  names?: string[];
  paths?: string[];
  namesPack?: string;
  nameOff?: number[];
  pathsPack?: string;
  pathOff?: number[];
  m3uStreamUrlPrefix?: string;
  categories?: Category[];
  countByCategoryId?: Record<string, number>;
  icons?: string[];
  cat?: number[];
  icon?: number[];
};

function packedStringsToColumns(
  meta: Pick<
    M3uCatalogColumnsV1,
    | "m3uStreamUrlPrefix"
    | "categories"
    | "countByCategoryId"
    | "icons"
  >,
  namesPack: string,
  nameOff: number[],
  pathsPack: string,
  pathOff: number[],
  cat: number[],
  icon: number[]
): M3uCatalogColumnsV1 {
  const enc = new TextEncoder();
  const names = enc.encode(namesPack);
  const paths = enc.encode(pathsPack);
  return attachColumnStoreViews({
    v: 2,
    ...meta,
    tvgIds: [""],
    tvgCountries: [""],
    store: packM3uColumnStore({
      names,
      paths,
      nameOff: Uint32Array.from(nameOff),
      pathOff: Uint32Array.from(pathOff),
      cat: Uint16Array.from(cat),
      icon: Uint16Array.from(icon),
    }),
  });
}

export function normalizeM3uColumnsFromDisk(
  o: LegacyM3uColumnsJson
): M3uCatalogColumnsV1 | null {
  if (o?.v === 2 && (o as { store?: string }).store) {
    return null;
  }
  if (o?.v !== 1) return null;
  const meta = {
    m3uStreamUrlPrefix: String(o.m3uStreamUrlPrefix ?? ""),
    categories: o.categories ?? [],
    countByCategoryId: o.countByCategoryId ?? {},
    icons: o.icons ?? [""],
  };
  if (o.namesPack && o.nameOff && o.pathsPack && o.pathOff) {
    return packedStringsToColumns(
      meta,
      o.namesPack,
      o.nameOff,
      o.pathsPack,
      o.pathOff,
      o.cat ?? [],
      o.icon ?? []
    );
  }
  if (!Array.isArray(o.names) || !Array.isArray(o.paths)) return null;
  const enc = new TextEncoder();
  const namesParts = o.names;
  const pathsParts = o.paths;
  let namesLen = 0;
  let pathsLen = 0;
  const nameOff = new Uint32Array(namesParts.length + 1);
  const pathOff = new Uint32Array(pathsParts.length + 1);
  for (let i = 0; i < namesParts.length; i++) {
    nameOff[i] = namesLen;
    namesLen += enc.encode(namesParts[i]!).length;
  }
  nameOff[namesParts.length] = namesLen;
  for (let i = 0; i < pathsParts.length; i++) {
    pathOff[i] = pathsLen;
    pathsLen += enc.encode(pathsParts[i]!).length;
  }
  pathOff[pathsParts.length] = pathsLen;
  const names = new Uint8Array(namesLen);
  const paths = new Uint8Array(pathsLen);
  let no = 0;
  let po = 0;
  for (const s of namesParts) {
    const b = enc.encode(s);
    names.set(b, no);
    no += b.length;
  }
  for (const s of pathsParts) {
    const b = enc.encode(s);
    paths.set(b, po);
    po += b.length;
  }
  return attachColumnStoreViews({
    v: 2,
    ...meta,
    tvgIds: [""],
    tvgCountries: [""],
    store: packM3uColumnStore({
      names,
      paths,
      nameOff,
      pathOff,
      cat: Uint16Array.from(o.cat ?? []),
      icon: Uint16Array.from(o.icon ?? []),
    }),
  });
}

export function m3uColumnsFromJson(raw: string): M3uCatalogColumnsV1 | null {
  try {
    return normalizeM3uColumnsFromDisk(JSON.parse(raw) as LegacyM3uColumnsJson);
  } catch {
    return null;
  }
}