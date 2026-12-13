import { CHARACTER_FACT_INPUT_LIMITS, normalizeSearch } from "@app/shared";
import { parseAsArrayOf, parseAsString, parseAsStringLiteral } from "nuqs/server";
import { z } from "zod";

import { parseAsSchema } from "@/lib/parse-as-schema";

import type { CharacterBooksImpressionFilter } from "./character-books-tab";
import type { CharacterDetailsTab } from "./character-routes";

import { CHARACTER_BOOKS_IMPRESSION_FILTERS, CHARACTER_BOOKS_LIST } from "./character-books-tab";
import { CHARACTER_DETAILS_TAB_DEFAULT, CHARACTER_DETAILS_TABS } from "./character-routes";

const CharacterBooksImpressionsParamSchema = z.union([
  z.enum(CHARACTER_BOOKS_IMPRESSION_FILTERS),
  z.literal("true").transform((): CharacterBooksImpressionFilter => "with"),
  z.literal("false").transform((): CharacterBooksImpressionFilter => "all"),
]);

export const characterDetailsParsers = {
  bookId: parseAsString,
  factBookId: parseAsString,
  impressions: parseAsSchema(CharacterBooksImpressionsParamSchema).withDefault(
    CHARACTER_BOOKS_LIST.noFilters.impressions,
  ),
  noteBook: parseAsArrayOf(parseAsString).withDefault([]),
  q: parseAsString.withDefault(""),
  relContext: parseAsString,
  tab: parseAsStringLiteral(CHARACTER_DETAILS_TABS).withDefault(CHARACTER_DETAILS_TAB_DEFAULT),
};

export function toCharacterDetailsTab(value: string): CharacterDetailsTab {
  return CHARACTER_DETAILS_TABS.find((tab) => tab === value) ?? CHARACTER_DETAILS_TAB_DEFAULT;
}

export function toCharacterFactsSearch(q: string): string {
  const search = normalizeSearch(q) ?? "";
  return search.length > CHARACTER_FACT_INPUT_LIMITS.searchMax ? "" : search;
}
