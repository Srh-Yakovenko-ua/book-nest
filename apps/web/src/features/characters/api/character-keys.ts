import type { BookCharacterSummaryQuery, Nullable } from "@app/shared";

import type { QueryKeyMatcher } from "@/lib/query-keys";
import type {
  BookCharactersControllerListParams,
  BookCharacterSuggestionsControllerListParams,
  CharacterGroupsControllerListParams,
  CharactersControllerDuplicateCandidatesParams,
  CharactersControllerFacetsParams,
  CharactersControllerGetByIdParams,
  CharactersControllerListParams,
} from "@/shared/api/generated/model";

import { matchesAnyKeyPrefix } from "@/lib/query-keys";

export type CharacterAggregateFactsFilters = {
  bookId: Nullable<string>;
  q: string;
};

export type CharacterFactsScope = {
  bookId: string;
  characterId: string;
};

const CHARACTERS_ROOT = "/api/characters";
const CHARACTER_GROUPS_ROOT = "/api/character-groups";

const BOOK_ROSTER = {
  finite: "page",
  infinite: "infinite",
  root: "book-roster",
} as const;

const FACTS = {
  aggregate: "aggregate",
  root: "facts",
  total: "facts-total",
} as const;

export const characterKeys = {
  all: [CHARACTERS_ROOT] as const,
  allBookRostersScope: () => [CHARACTERS_ROOT, BOOK_ROSTER.root] as const,
  allBooksScope: () => [CHARACTERS_ROOT, "books"] as const,
  allBookSummariesScope: () => [CHARACTERS_ROOT, "book-summary"] as const,
  allDetailsScope: () => [CHARACTERS_ROOT, "details"] as const,
  allFactsScope: () => [CHARACTERS_ROOT, FACTS.root] as const,
  bookRoster: (bookId: string, params: BookCharactersControllerListParams) =>
    [CHARACTERS_ROOT, BOOK_ROSTER.root, bookId, BOOK_ROSTER.finite, params] as const,
  bookRosterFiniteScope: (bookId: string) =>
    [CHARACTERS_ROOT, BOOK_ROSTER.root, bookId, BOOK_ROSTER.finite] as const,
  bookRosterInfinite: (bookId: string, params: BookCharactersControllerListParams) =>
    [CHARACTERS_ROOT, BOOK_ROSTER.root, bookId, BOOK_ROSTER.infinite, params] as const,
  bookRosterInfiniteScope: (bookId: string) =>
    [CHARACTERS_ROOT, BOOK_ROSTER.root, bookId, BOOK_ROSTER.infinite] as const,
  bookRosterScope: (bookId: string) => [CHARACTERS_ROOT, BOOK_ROSTER.root, bookId] as const,
  books: (characterId: string) => [...characterKeys.allBooksScope(), characterId] as const,
  bookSummary: (bookId: string, bookContext: BookCharacterSummaryQuery) =>
    [...characterKeys.bookSummaryScope(bookId), bookContext] as const,
  bookSummaryScope: (bookId: string) => [...characterKeys.allBookSummariesScope(), bookId] as const,
  customLabels: () => [CHARACTERS_ROOT, "custom-labels"] as const,
  deletionPreview: (characterId: string) =>
    [CHARACTERS_ROOT, "deletion-preview", characterId] as const,
  details: (characterId: string, params: CharactersControllerGetByIdParams) =>
    [...characterKeys.detailsScope(characterId), params] as const,
  detailsScope: (characterId: string) => [...characterKeys.allDetailsScope(), characterId] as const,
  duplicates: (params: CharactersControllerDuplicateCandidatesParams) =>
    [CHARACTERS_ROOT, "duplicates", params] as const,
  exploreSummary: (characterId: string) =>
    [...characterKeys.exploreSummaryScope(), characterId] as const,
  exploreSummaryScope: () => [CHARACTERS_ROOT, "explore-summary"] as const,
  facets: (params: CharactersControllerFacetsParams) =>
    [...characterKeys.facetsScope(), params] as const,
  facetsScope: () => [CHARACTERS_ROOT, "facets"] as const,
  factsAggregate: (characterId: string, filters: CharacterAggregateFactsFilters) =>
    [CHARACTERS_ROOT, FACTS.root, characterId, FACTS.aggregate, filters] as const,
  factsCharacterScope: (characterId: string) =>
    [...characterKeys.allFactsScope(), characterId] as const,
  factsTotal: ({ bookId, characterId }: CharacterFactsScope) =>
    [...characterKeys.factsTotalCharacterScope(characterId), bookId] as const,
  factsTotalCharacterScope: (characterId: string) =>
    [CHARACTERS_ROOT, FACTS.total, characterId] as const,
  groupName: (groupId: string) => [...characterKeys.groupOptionsScope(), "name", groupId] as const,
  groupOptions: (params: CharacterGroupsControllerListParams) =>
    [...characterKeys.groupOptionsScope(), params] as const,
  groupOptionsScope: () => [CHARACTER_GROUPS_ROOT, "options"] as const,
  overview: () => [CHARACTERS_ROOT, "overview"] as const,
  ownerEdit: (characterId: string) => [CHARACTERS_ROOT, "owner-edit", characterId] as const,
  search: (params: CharactersControllerListParams) => [CHARACTERS_ROOT, "search", params] as const,
  searchScope: () => [CHARACTERS_ROOT, "search"] as const,
  suggestions: (bookId: string, params: BookCharacterSuggestionsControllerListParams) =>
    [...characterKeys.suggestionsScope(bookId), params] as const,
  suggestionsScope: (bookId: string) => [CHARACTERS_ROOT, "suggestions", bookId] as const,
  unlinkPreview: ({ bookId, characterId }: CharacterFactsScope) =>
    [CHARACTERS_ROOT, "unlink-preview", bookId, characterId] as const,
};

const matchesCharacterKey = matchesAnyKeyPrefix(characterKeys.all);

const matchesBookSummaryKey = matchesAnyKeyPrefix(characterKeys.allBookSummariesScope());

export const matchesTitledCharacterKey: QueryKeyMatcher = (query) =>
  matchesCharacterKey(query) && !matchesBookSummaryKey(query);
