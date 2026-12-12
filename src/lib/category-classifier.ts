/**
 * Provider-agnostic category classification.
 *
 * 1. Normalise: drop emoji flags, stars and other decorations; fold accents.
 * 2. Look for a country / language / region word anywhere in the title
 *    (names, aliases, demonyms). A word beats a prefix.
 * 3. Otherwise read a delimited leading code ("|PH|", "AS|", "[UK]", "IN:").
 *    Ambiguous codes (AM, AR, SA) use the defaults in the table.
 * 4. Otherwise the category is "Other".
 *
 * Nothing here calls a network or an AI model. Leftover "Other" names can be
 * handed to an optional classifier later through {@link setOtherCategoryResolver}.
 */

import type { TvRegion } from "@/lib/geo-continent";
import {
  AMBIGUOUS_PREFIX_DEFAULT,
  COUNTRY_ROWS,
  NON_PLACE_PREFIX_CODES,
  type CountryRow,
  type RegionOrOther,
} from "@/lib/country-region-table";

export type CategoryClassification = {
  region: RegionOrOther;
  /** Table key of the matched country / block, or null. */
  countryKey: string | null;
  /** Display name of the matched country / block, or null. */
  countryName: string | null;
  matchedBy: "word" | "prefix" | "none";
};

const ROW_BY_KEY = new Map(COUNTRY_ROWS.map((r) => [r.key, r]));

/** Fold accents, drop flag emoji and decoration, upper-case. Keeps separators. */
export function normalizeCategoryText(raw: string): string {
  return (raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    // Regional-indicator flag pairs and other emoji / pictographs.
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, " ")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, " ")
    .toUpperCase();
}

/** Words of a title, separators turned into spaces. */
function wordsOf(text: string): string {
  return " " + text.replace(/[^A-Z0-9]+/g, " ").trim() + " ";
}

type WordEntry = { word: string; row: CountryRow };
const WORD_INDEX: WordEntry[] = COUNTRY_ROWS.flatMap((row) =>
  (row.words ?? []).map((word) => ({ word: wordsOf(normalizeCategoryText(word)).trim(), row }))
).sort((a, b) => b.word.length - a.word.length);

const CODE_INDEX = new Map<string, CountryRow>();
for (const row of COUNTRY_ROWS) {
  for (const code of row.codes ?? []) {
    if (!CODE_INDEX.has(code)) CODE_INDEX.set(code, row);
  }
}

/**
 * Leading delimited code: "|AS| X", "AS| X", "[UK] X", "(PH) X", "IN: X",
 * "ASIA - X", "★ USA ★" (decoration already removed). Returns the code and the rest.
 */
export function splitLeadingCode(
  raw: string
): { code: string; rest: string } | null {
  const t = normalizeCategoryText(raw).trim();
  let m = t.match(/^[|\[(]\s*([A-Z0-9]{1,6})\s*[|\])]/);
  if (m) return { code: m[1]!, rest: t.slice(m[0].length).replace(/^[\s\-:|]+/, "") };
  m = t.match(/^([A-Z]{2,6})\s*[|:\-]/);
  if (m) return { code: m[1]!, rest: t.slice(m[0].length).trim() };
  m = t.match(/^([A-Z]{2,6})\s*[★*]+/);
  if (m) return { code: m[1]!, rest: t.slice(m[0].length) };
  return null;
}

function findWord(text: string): CountryRow | null {
  const hay = wordsOf(text);
  for (const { word, row } of WORD_INDEX) {
    if (word && hay.includes(" " + word + " ")) return row;
  }
  return null;
}

function fromRow(row: CountryRow, matchedBy: "word" | "prefix"): CategoryClassification {
  return {
    region: row.region,
    countryKey: row.key,
    countryName: row.name,
    matchedBy,
  };
}

const OTHER: CategoryClassification = {
  region: "Other",
  countryKey: null,
  countryName: null,
  matchedBy: "none",
};

export function classifyCategory(rawName: string): CategoryClassification {
  const text = normalizeCategoryText(rawName);
  if (!text.trim()) return OTHER;

  const lead = splitLeadingCode(rawName);
  const body = lead ? lead.rest : text;

  // A country / language word in the title beats any prefix.
  const wordHit = findWord(body) ?? (lead ? null : findWord(text));
  if (wordHit) {
    // "UK | ASIAN" / "USA | ASIAN": the prefix names the audience's country and
    // the word is a genre. Keep the prefix country when it is a real country.
    if (lead && /\bASIAN?\b/.test(wordsOf(body)) && wordHit.key === "ASIA") {
      const prefixRow = CODE_INDEX.get(lead.code);
      if (prefixRow && !["ASIA", "EU", "ARB", "LAT", "AFR"].includes(prefixRow.key)) {
        return fromRow(prefixRow, "prefix");
      }
    }
    return fromRow(wordHit, "word");
  }
  if (lead) {
    const wholeWord = findWord(text);
    if (wholeWord && !lead) return fromRow(wholeWord, "word");
  } else {
    const w = findWord(text);
    if (w) return fromRow(w, "word");
  }

  if (lead) {
    const code = lead.code;
    if (NON_PLACE_PREFIX_CODES.has(code)) return OTHER;
    const amb = AMBIGUOUS_PREFIX_DEFAULT[code];
    if (amb === "NA_BLOCK") {
      return { region: "North America", countryKey: "AM", countryName: "Americas", matchedBy: "prefix" };
    }
    if (amb === "ARB") {
      const row = ROW_BY_KEY.get("ARB")!;
      return fromRow(row, "prefix");
    }
    const row = CODE_INDEX.get(code);
    if (row) return fromRow(row, "prefix");
  }

  // Arabic script anywhere means Arabic TV.
  if (/[\u0600-\u06FF]/.test(rawName)) return fromRow(ROW_BY_KEY.get("ARB")!, "word");

  return OTHER;
}

export function classifiedRegion(rawName: string): RegionOrOther {
  return classifyCategory(rawName).region;
}

export function classifiedTvRegion(rawName: string): TvRegion | null {
  const r = classifiedRegion(rawName);
  return r === "Other" ? null : r;
}

/**
 * Hook for a later, optional classifier (for example an AI model) that can look
 * at names the table leaves as "Other". Nothing registers one today, and the
 * app never calls out to a model.
 */
export type OtherCategoryResolver = (
  names: string[]
) => Promise<Record<string, CategoryClassification | null>>;

let otherResolver: OtherCategoryResolver | null = null;

export function setOtherCategoryResolver(resolver: OtherCategoryResolver | null): void {
  otherResolver = resolver;
}

export function getOtherCategoryResolver(): OtherCategoryResolver | null {
  return otherResolver;
}
