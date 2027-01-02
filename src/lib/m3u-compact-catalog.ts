import type { Category, LiveStream } from "@/lib/xtream-types";
import { resolveM3uDirectSource } from "@/lib/m3u-direct-source";

class GrowingUtf8 {
  private buf = new Uint8Array(256 * 1024);
  private len = 0;
  private readonly enc = new TextEncoder();

  get length(): number {
    return this.len;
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

  toString(): string {
    return new TextDecoder().decode(this.buf.subarray(0, this.len));
  }

  slice(start: number, end: number): string {
    return new TextDecoder().decode(this.buf.subarray(start, end));
  }
}

export type M3uCatalogColumnsV1 = {
  v: 1;
  m3uStreamUrlPrefix: string;
  categories: Category[];
  countByCategoryId: Record<string, number>;
  icons: string[];
  /** All channel names in one buffer; row `i` is `namesPack[nameOff[i]..nameOff[i+1])`. */
  namesPack: string;
  nameOff: Uint32Array;
  /** Path suffixes (after {@link m3uStreamUrlPrefix}) packed like names. */
  pathsPack: string;
  pathOff: Uint32Array;
  /** Category row index (into {@link categories}) per stream. */
  cat: Uint16Array;
  /** Icon intern table index per stream. */
  icon: Uint16Array;
};

export type M3uCatalogBuildScratch = {
  icons: string[];
  iconLookup: Map<string, number>;
  namesUtf8: GrowingUtf8;
  nameOff: number[];
  pathPrefix: string;
  pathsUtf8: GrowingUtf8;
  pathOff: number[];
  cat: number[];
  icon: number[];
};

export function createM3uCatalogBuildScratch(
  expectedStreams = 0
): M3uCatalogBuildScratch {
  const n = expectedStreams > 0 ? expectedStreams : 0;
  return {
    icons: [""],
    iconLookup: new Map([["", 0]]),
    namesUtf8: new GrowingUtf8(),
    nameOff: [],
    pathPrefix: "",
    pathsUtf8: new GrowingUtf8(),
    pathOff: [],
    cat: n > 0 ? new Array(n) : [],
    icon: n > 0 ? new Array(n) : [],
  };
}

/** Extends stored suffixes when the shared URL prefix shortens. */
function widenM3uPathSuffixes(scratch: M3uCatalogBuildScratch, dropped: string): void {
  const n = scratch.pathOff.length;
  if (n === 0) return;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const start = scratch.pathOff[i]!;
    const end =
      i + 1 < n ? scratch.pathOff[i + 1]! : scratch.pathsUtf8.length;
    parts.push(dropped + scratch.pathsUtf8.slice(start, end));
  }
  scratch.pathsUtf8 = new GrowingUtf8();
  const nextOff: number[] = [];
  for (const part of parts) {
    nextOff.push(scratch.pathsUtf8.append(part));
  }
  scratch.pathOff = nextOff;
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

export function pushM3uCatalogRow(
  scratch: M3uCatalogBuildScratch,
  row: {
    name: string;
    path: string;
    categoryIndex: number;
    iconIndex: number;
  },
  writeIndex?: number
): void {
  if (writeIndex !== undefined) {
    scratch.nameOff.push(scratch.namesUtf8.length);
    scratch.namesUtf8.append(row.name);
    pushM3uPathUrl(scratch, row.path);
    scratch.cat[writeIndex] = row.categoryIndex;
    scratch.icon[writeIndex] = row.iconIndex;
    return;
  }
  scratch.nameOff.push(scratch.namesUtf8.length);
  scratch.namesUtf8.append(row.name);
  pushM3uPathUrl(scratch, row.path);
  scratch.cat.push(row.categoryIndex);
  scratch.icon.push(row.iconIndex);
}

function packStringColumn(parts: string[]): { pack: string; off: Uint32Array } {
  const n = parts.length;
  const off = new Uint32Array(n + 1);
  let pack = "";
  for (let i = 0; i < n; i++) {
    off[i] = pack.length;
    pack += parts[i]!;
  }
  off[n] = pack.length;
  return { pack, off };
}

/** Mutates {@link paths} in place; returns prefix or "". */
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
  return columns.namesPack.slice(columns.nameOff[row]!, columns.nameOff[row + 1]!);
}

export function m3uPathAt(columns: M3uCatalogColumnsV1, row: number): string {
  return columns.pathsPack.slice(columns.pathOff[row]!, columns.pathOff[row + 1]!);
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
  const namesPack = scratch.namesUtf8.toString();
  scratch.namesUtf8 = new GrowingUtf8();
  const nameOff = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) {
    nameOff[i] = scratch.nameOff[i] ?? namesPack.length;
  }
  nameOff[n] = namesPack.length;

  const pathOff = new Uint32Array(n + 1);
  for (let i = 0; i < n; i++) {
    pathOff[i] = scratch.pathOff[i] ?? scratch.pathsUtf8.length;
  }
  pathOff[n] = scratch.pathsUtf8.length;

  const rawPrefix = scratch.pathPrefix;
  let prefix = rawPrefix;
  let pathsPack = scratch.pathsUtf8.toString();
  scratch.pathsUtf8 = new GrowingUtf8();
  let pathOffOut = pathOff;
  if (rawPrefix.length < 20) {
    prefix = "";
    const full = new Uint32Array(n + 1);
  let pack = "";
    for (let i = 0; i < n; i++) {
      full[i] = pack.length;
      const start = scratch.pathOff[i]!;
      const end = i + 1 < n ? scratch.pathOff[i + 1]! : pathsPack.length;
      const suffix = pathsPack.slice(start, end);
      pack += rawPrefix + suffix;
    }
    full[n] = pack.length;
    pathsPack = pack;
    pathOffOut = full;
  }

  return {
    v: 1,
    m3uStreamUrlPrefix: prefix,
    categories: columns.categories,
    countByCategoryId: columns.countByCategoryId,
    icons: scratch.icons,
    namesPack,
    nameOff,
    pathsPack,
    pathOff: pathOffOut,
    cat: Uint16Array.from(scratch.cat),
    icon: Uint16Array.from(scratch.icon),
  };
}

export function materializeM3uLiveStream(
  columns: M3uCatalogColumnsV1,
  streamId: number
): LiveStream | null {
  const i = streamId - 1;
  if (i < 0 || i >= m3uCatalogStreamCount(columns)) return null;
  const catRow = columns.categories[columns.cat[i]!];
  if (!catRow) return null;
  return {
    num: streamId,
    name: m3uNameAt(columns, i),
    stream_type: "live",
    stream_id: streamId,
    stream_icon: columns.icons[columns.icon[i]!] ?? "",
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
  return Buffer.byteLength(m3uColumnsToJson(columns), "utf8") / n;
}

export function m3uColumnsToJson(columns: M3uCatalogColumnsV1): string {
  return JSON.stringify({
    v: columns.v,
    m3uStreamUrlPrefix: columns.m3uStreamUrlPrefix,
    categories: columns.categories,
    countByCategoryId: columns.countByCategoryId,
    icons: columns.icons,
    namesPack: columns.namesPack,
    nameOff: Array.from(columns.nameOff),
    pathsPack: columns.pathsPack,
    pathOff: Array.from(columns.pathOff),
    cat: Array.from(columns.cat),
    icon: Array.from(columns.icon),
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

export function normalizeM3uColumnsFromDisk(
  o: LegacyM3uColumnsJson
): M3uCatalogColumnsV1 | null {
  if (o?.v !== 1) return null;
  if (o.namesPack && o.nameOff && o.pathsPack && o.pathOff) {
    return {
      v: 1,
      m3uStreamUrlPrefix: String(o.m3uStreamUrlPrefix ?? ""),
      categories: o.categories ?? [],
      countByCategoryId: o.countByCategoryId ?? {},
      icons: o.icons ?? [""],
      namesPack: o.namesPack,
      nameOff: Uint32Array.from(o.nameOff),
      pathsPack: o.pathsPack,
      pathOff: Uint32Array.from(o.pathOff),
      cat: Uint16Array.from(o.cat ?? []),
      icon: Uint16Array.from(o.icon ?? []),
    };
  }
  if (!Array.isArray(o.names) || !Array.isArray(o.paths)) return null;
  const names = packStringColumn(o.names);
  const paths = packStringColumn(o.paths);
  return {
    v: 1,
    m3uStreamUrlPrefix: String(o.m3uStreamUrlPrefix ?? ""),
    categories: o.categories ?? [],
    countByCategoryId: o.countByCategoryId ?? {},
    icons: o.icons ?? [""],
    namesPack: names.pack,
    nameOff: names.off,
    pathsPack: paths.pack,
    pathOff: paths.off,
    cat: Uint16Array.from(o.cat ?? []),
    icon: Uint16Array.from(o.icon ?? []),
  };
}

export function m3uColumnsFromJson(raw: string): M3uCatalogColumnsV1 | null {
  try {
    return normalizeM3uColumnsFromDisk(JSON.parse(raw) as LegacyM3uColumnsJson);
  } catch {
    return null;
  }
}