import type { Category } from "@/lib/xtream-types";
import type { M3uCatalogColumnsV1 } from "@/lib/m3u-compact-catalog";
import { countryFromTvgId } from "@/lib/channel-country";
import {
  ISO_INDEX_UNKNOWN,
  isoIndexFromAlpha2,
} from "@/lib/m3u-country-iso-index";

const MAGIC = 0x4d525453; // "STRM" LE
const VERSION = 4;
const HEADER_BASE = 16;

export function m3uColumnStoreByteLength(columns: M3uCatalogColumnsV1): number {
  return columns.store.length;
}

function writeString(buf: Buffer, off: number, s: string): number {
  const b = Buffer.from(s, "utf8");
  buf.writeUInt16LE(b.length, off);
  b.copy(buf, off + 2);
  return off + 2 + b.length;
}

function readString(buf: Buffer, off: number): { value: string; next: number } {
  const len = buf.readUInt16LE(off);
  const start = off + 2;
  return {
    value: buf.subarray(start, start + len).toString("utf8"),
    next: start + len,
  };
}

function writeCategory(buf: Buffer, off: number, c: Category): number {
  const id = Buffer.from(String(c.category_id), "utf8");
  const name = Buffer.from(String(c.category_name), "utf8");
  buf.writeUInt8(id.length, off);
  id.copy(buf, off + 1);
  buf.writeUInt16LE(name.length, off + 1 + id.length);
  name.copy(buf, off + 3 + id.length);
  return off + 3 + id.length + name.length;
}

function readCategory(buf: Buffer, off: number): { value: Category; next: number } {
  const idLen = buf.readUInt8(off);
  const idStart = off + 1;
  const id = buf.subarray(idStart, idStart + idLen).toString("utf8");
  const nameLen = buf.readUInt16LE(idStart + idLen);
  const nameStart = idStart + idLen + 2;
  const category_name = buf
    .subarray(nameStart, nameStart + nameLen)
    .toString("utf8");
  return {
    value: { category_id: id, category_name, parent_id: 0 },
    next: nameStart + nameLen,
  };
}

function writeStringPool(buf: Buffer, off: number, pool: string[]): number {
  buf.writeUInt32LE(pool.length, off);
  off += 4;
  for (const s of pool) off = writeString(buf, off, s);
  return off;
}

function readStringPool(buf: Buffer, off: number): { pool: string[]; next: number } {
  const n = buf.readUInt32LE(off);
  off += 4;
  const pool: string[] = [];
  for (let i = 0; i < n; i++) {
    const hit = readString(buf, off);
    pool.push(hit.value);
    off = hit.next;
  }
  return { pool, next: off };
}

/** Encode catalog columns + metadata into one file buffer (single allocation). */
export function encodeM3uCatalogDiskFile(
  columns: M3uCatalogColumnsV1,
  expiresAt: number,
  countByCategoryId: Record<string, number>
): Buffer {
  const icons = columns.icons;
  const categories = columns.categories;
  const fileVer = VERSION;
  let metaLen = HEADER_BASE + 8;
  const prefixBuf = Buffer.from(columns.m3uStreamUrlPrefix, "utf8");
  metaLen += 4 + prefixBuf.length;
  metaLen += 4;
  for (const ic of icons) metaLen += 2 + Buffer.byteLength(ic, "utf8");
  metaLen += 4;
  for (const c of categories) {
    metaLen +=
      1 +
      Buffer.byteLength(String(c.category_id), "utf8") +
      2 +
      Buffer.byteLength(String(c.category_name), "utf8");
  }
  metaLen += 4 + Object.keys(countByCategoryId).length * (2 + 2 + 4);
  metaLen = align4(metaLen + 4) + columns.store.length;

  const store = columns.store;
  const out = Buffer.alloc(metaLen);
  let o = 0;
  out.writeUInt32LE(MAGIC, o);
  o += 4;
  out.writeUInt8(fileVer, o);
  o += 1;
  o += 3;
  out.writeDoubleLE(expiresAt, o);
  o += 8;
  out.writeUInt32LE(prefixBuf.length, o);
  o += 4;
  prefixBuf.copy(out, o);
  o += prefixBuf.length;

  o = writeStringPool(out, o, icons);

  out.writeUInt32LE(categories.length, o);
  o += 4;
  for (const c of categories) o = writeCategory(out, o, c);

  const countKeys = Object.keys(countByCategoryId);
  out.writeUInt32LE(countKeys.length, o);
  o += 4;
  for (const k of countKeys) {
    o = writeString(out, o, k);
    out.writeUInt32LE(countByCategoryId[k] ?? 0, o);
    o += 4;
  }

  while (o % 4 !== 0) {
    out.writeUInt8(0, o);
    o += 1;
  }
  out.writeUInt32LE(store.length, o);
  o += 4;
  store.copy(out, o);
  return out;
}

export function decodeM3uCatalogDiskFile(
  file: Buffer,
  nowMs = Date.now(),
  opts?: { allowStale?: boolean }
): { columns: M3uCatalogColumnsV1; countByCategoryId: Record<string, number> } | null {
  if (file.length < HEADER_BASE + 4) return null;
  if (file.readUInt32LE(0) !== MAGIC) return null;
  const fileVer = file.readUInt8(4);
  if (fileVer !== 2 && fileVer !== 3 && fileVer !== 4) return null;
  const expiresAt = file.readDoubleLE(8);
  if (expiresAt <= nowMs && !opts?.allowStale) return null;

  let o = HEADER_BASE;
  const prefixLen = file.readUInt32LE(o);
  o += 4;
  const m3uStreamUrlPrefix = file.subarray(o, o + prefixLen).toString("utf8");
  o += prefixLen;

  const iconsHit = readStringPool(file, o);
  o = iconsHit.next;
  const icons = iconsHit.pool;

  let tvgIds: string[] | undefined;
  let tvgCountries: string[] | undefined;
  if (fileVer === 3) {
    const tvgIdHit = readStringPool(file, o);
    o = tvgIdHit.next;
    tvgIds = tvgIdHit.pool.length ? tvgIdHit.pool : [""];
    const tvgCountryHit = readStringPool(file, o);
    o = tvgCountryHit.next;
    tvgCountries = tvgCountryHit.pool.length ? tvgCountryHit.pool : [""];
  }

  const catCount = file.readUInt32LE(o);
  o += 4;
  const categories: Category[] = [];
  for (let i = 0; i < catCount; i++) {
    const hit = readCategory(file, o);
    categories.push(hit.value);
    o = hit.next;
  }

  const mapCount = file.readUInt32LE(o);
  o += 4;
  const countByCategoryId: Record<string, number> = {};
  for (let i = 0; i < mapCount; i++) {
    const key = readString(file, o);
    o = key.next;
    countByCategoryId[key.value] = file.readUInt32LE(o);
    o += 4;
  }

  while (o % 4 !== 0) o += 1;
  const storeLen = file.readUInt32LE(o);
  o += 4;
  if (o + storeLen > file.length) return null;
  const store = file.subarray(o, o + storeLen);

  const columns = attachColumnStoreViews({
    v: 2,
    m3uStreamUrlPrefix,
    categories,
    countByCategoryId,
    icons,
    tvgIds,
    tvgCountries,
    store,
  });
  if (fileVer === 3 && tvgIds && tvgCountries) {
    upgradeLegacyV3CountryIso(columns, tvgIds, tvgCountries);
  }
  return { columns, countByCategoryId };
}

function upgradeLegacyV3CountryIso(
  columns: M3uCatalogColumnsV1,
  tvgIds: string[],
  tvgCountries: string[]
): void {
  const n = columns.countryIso.length;
  const tvgIdCol = columns.tvgId;
  const tvgCountryCol = columns.tvgCountry;
  if (!tvgIdCol || !tvgCountryCol) return;
  for (let i = 0; i < n; i++) {
    if (columns.countryIso[i] !== ISO_INDEX_UNKNOWN) continue;
    const tc = tvgCountries[tvgCountryCol[i]!] ?? "";
    if (tc) {
      const idx = isoIndexFromAlpha2(tc.trim().toUpperCase());
      if (idx !== ISO_INDEX_UNKNOWN) {
        columns.countryIso[i] = idx;
        continue;
      }
    }
    const tid = tvgIds[tvgIdCol[i]!] ?? "";
    const fromId = countryFromTvgId(tid);
    if (fromId) columns.countryIso[i] = isoIndexFromAlpha2(fromId);
  }
}

/** Build typed-array views from a packed {@link store} layout. */
export function attachColumnStoreViews(
  base: Omit<
    M3uCatalogColumnsV1,
    | "names"
    | "paths"
    | "nameOff"
    | "pathOff"
    | "cat"
    | "icon"
    | "countryIso"
    | "tvgId"
    | "tvgCountry"
  >
): M3uCatalogColumnsV1 {
  const store = base.store;
  const layout = m3uColumnStoreLayout(store);
  const { n, namesStart, namesLen, pathsStart, pathsLen, offStart, catStart } =
    layout;
  const iconStart = catStart + n * 2;
  const tail = store.length - iconStart;
  const hasTvgV3 = tail >= n * 6;
  const hasCountryColumn = !hasTvgV3 && tail >= n * 4;
  const tvgIdStart = iconStart + n * 2;
  const tvgCountryStart = hasTvgV3 ? tvgIdStart + n * 2 : tvgIdStart;

  let countryIso: Uint16Array;
  if (hasCountryColumn) {
    countryIso = new Uint16Array(
      store.buffer,
      store.byteOffset + iconStart + n * 2,
      n
    );
  } else {
    countryIso = new Uint16Array(n);
  }

  return {
    ...base,
    v: 2,
    names: store.subarray(namesStart, namesStart + namesLen),
    paths: store.subarray(pathsStart, pathsStart + pathsLen),
    nameOff: new Uint32Array(
      store.buffer,
      store.byteOffset + offStart,
      n + 1
    ),
    pathOff: new Uint32Array(
      store.buffer,
      store.byteOffset + offStart + (n + 1) * 4,
      n + 1
    ),
    cat: new Uint16Array(store.buffer, store.byteOffset + catStart, n),
    icon: new Uint16Array(store.buffer, store.byteOffset + iconStart, n),
    countryIso,
    tvgId: hasTvgV3
      ? new Uint16Array(store.buffer, store.byteOffset + tvgIdStart, n)
      : undefined,
    tvgCountry: hasTvgV3
      ? new Uint16Array(store.buffer, store.byteOffset + tvgCountryStart, n)
      : undefined,
  };
}

function align4(n: number): number {
  return (n + 3) & ~3;
}

/** Pack stream columns into a single Buffer (layout header + blob + typed arrays). */
export function packM3uColumnStore(opts: {
  names: Uint8Array;
  paths: Uint8Array;
  nameOff: Uint32Array;
  pathOff: Uint32Array;
  cat: Uint16Array;
  icon: Uint16Array;
  countryIso?: Uint16Array;
}): Buffer {
  const n = opts.cat.length;
  const namesLen = opts.names.length;
  const pathsLen = opts.paths.length;
  const namesStart = 12;
  const pathsStart = align4(namesStart + namesLen);
  const offStart = align4(pathsStart + pathsLen);
  const catStart = offStart + (n + 1) * 4 + (n + 1) * 4;
  const storeLen = catStart + n * 6;
  const store = Buffer.alloc(storeLen);
  store.writeUInt32LE(n, 0);
  store.writeUInt32LE(namesLen, 4);
  store.writeUInt32LE(pathsLen, 8);
  store.set(opts.names, namesStart);
  store.set(opts.paths, pathsStart);
  let o = offStart;
  for (let i = 0; i <= n; i++) {
    store.writeUInt32LE(opts.nameOff[i]!, o);
    o += 4;
  }
  for (let i = 0; i <= n; i++) {
    store.writeUInt32LE(opts.pathOff[i]!, o);
    o += 4;
  }
  for (let i = 0; i < n; i++) store.writeUInt16LE(opts.cat[i]!, catStart + i * 2);
  for (let i = 0; i < n; i++) {
    store.writeUInt16LE(opts.icon[i]!, catStart + n * 2 + i * 2);
  }
  const countryIso = opts.countryIso ?? new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    store.writeUInt16LE(countryIso[i]!, catStart + n * 4 + i * 2);
  }
  return store;
}

export function m3uColumnStoreLayout(store: Buffer): {
  n: number;
  namesStart: number;
  namesLen: number;
  pathsStart: number;
  pathsLen: number;
  offStart: number;
  catStart: number;
} {
  const n = store.readUInt32LE(0);
  const namesLen = store.readUInt32LE(4);
  const pathsLen = store.readUInt32LE(8);
  const namesStart = 12;
  const pathsStart = align4(namesStart + namesLen);
  const offStart = align4(pathsStart + pathsLen);
  const catStart = offStart + (n + 1) * 4 + (n + 1) * 4;
  return { n, namesStart, namesLen, pathsStart, pathsLen, offStart, catStart };
}