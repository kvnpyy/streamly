/**
 * Display label for a provider category name.
 *
 * Providers decorate category names with region or country codes and symbols
 * ("|AS| ARMENIA", "[UK] SPORTS", "★ USA ★", emoji flags). For display, a
 * leading code is replaced by the country / block name when the code is all the
 * title says about the place, and dropped when the title already names it.
 * Decorations are removed. The raw name is still what search, region detection
 * and saved preferences use.
 */

import { classifyCategory, normalizeCategoryText, splitLeadingCode } from "@/lib/category-classifier";
import { COUNTRY_ROWS } from "@/lib/country-region-table";

const CODE_NAME = new Map<string, string>();
for (const row of COUNTRY_ROWS) {
  for (const code of row.codes ?? []) {
    if (!CODE_NAME.has(code)) CODE_NAME.set(code, row.name);
  }
}
CODE_NAME.set("AM", "Americas");
CODE_NAME.set("NA", "North America");

/** Remove emoji, stars and repeated separator decoration, keep letters and digits. */
function stripDecorations(text: string): string {
  return text
    .replace(/[\u{1F1E6}-\u{1F1FF}]/gu, " ")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, " ")
    .replace(/[★☆✦✧✩✪✫✬✭✮✯✰◆◇■□●○►▶➤❖✔✓♦♠♣♥]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s|\-:·•]+|[\s|\-:·•]+$/g, "")
    .trim();
}

export function formatCategoryLabel(name: string | null | undefined): string {
  const raw = (name ?? "").trim();
  if (!raw) return raw;

  const lead = splitLeadingCode(raw);
  const cleanedAll = stripDecorations(raw);
  // Keep the provider's own accents: the splitter works on accent-folded text,
  // so take the tail of the original string by length instead of its "rest".
  const rawRest = lead
    ? stripDecorations(raw.slice(raw.length - lead.rest.length))
    : "";
  if (!lead) return (cleanedAll) || raw;

  const rest = rawRest;
  const codeName = CODE_NAME.get(lead.code);
  if (!rest) return codeName ?? cleanedAll ?? raw;

  // Does the rest already name the place (or another place)? Then the code is redundant.
  // "|AS| ARMENIA": the rest is the country itself, so show its proper name.
  const selfClass = classifyCategory(rest);
  if (
    selfClass.countryName &&
    rest.toUpperCase() === selfClass.countryName.toUpperCase()
  ) {
    return selfClass.countryName;
  }

  const restClass = classifyCategory(rest);
  const restNorm = " " + normalizeCategoryText(rest).replace(/[^A-Z0-9]+/g, " ") + " ";
  const codeWord = codeName ? " " + codeName.toUpperCase() + " " : "";
  const redundant =
    restClass.matchedBy === "word" || (codeWord !== "" && restNorm.includes(codeWord));

  if (!codeName || redundant) {
    // "FRANCE HEVC": lead with the country's proper name when the rest starts with it.
    if (
      restClass.countryName &&
      rest.toUpperCase().startsWith(restClass.countryName.toUpperCase() + " ")
    ) {
      return restClass.countryName + rest.slice(restClass.countryName.length);
    }
    return rest || raw;
  }

  // The code carries the place and the rest is a genre: "United States Sports".
  return (codeName + " " + rest);
}
