import {
  CHARACTER_RELATIONSHIP_LIST_LIMITS,
  CharacterRelationshipListSortSchema,
  normalizeSearch,
  RelationshipBookStateStatusSchema,
  RelationshipCategorySchema,
  RelationshipTypeSchema,
} from "@app/shared";
import {
  type inferParserType,
  parseAsArrayOf,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";

import type { FilterDimension } from "@/lib/filters/count-active-dimensions";
import type { CharacterRelationshipsControllerListParams } from "@/shared/api/generated/model";

import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";

import type { RelationshipScope } from "./relationship-scope";

export const RELATIONSHIP_LIST_QUERY = {
  canonicalValues: ["true", "false"],
  sortDefault: "name_asc",
  sortOptions: CharacterRelationshipListSortSchema.options,
} as const;

export const RELATIONSHIP_LIST_PARSERS = {
  relBook: parseAsString,
  relCanon: parseAsStringLiteral(RELATIONSHIP_LIST_QUERY.canonicalValues),
  relCat: parseAsArrayOf(parseAsStringLiteral(RelationshipCategorySchema.options)).withDefault([]),
  relQ: parseAsString.withDefault(""),
  relSort: parseAsStringLiteral(RELATIONSHIP_LIST_QUERY.sortOptions).withDefault(
    RELATIONSHIP_LIST_QUERY.sortDefault,
  ),
  relStatus: parseAsArrayOf(
    parseAsStringLiteral(RelationshipBookStateStatusSchema.options),
  ).withDefault([]),
  relType: parseAsArrayOf(parseAsStringLiteral(RelationshipTypeSchema.options)).withDefault([]),
};

export type RelationshipAdvancedFilters = Pick<
  RelationshipListQueryState,
  "relBook" | "relCanon" | "relStatus" | "relType"
>;

export type RelationshipCanonicalFilter = (typeof RELATIONSHIP_LIST_QUERY.canonicalValues)[number];

export type RelationshipListCriteria = Omit<
  CharacterRelationshipsControllerListParams,
  "contextBookId" | "pageNumber" | "pageSize" | "scope" | "scopeId"
>;

export type RelationshipListQueryState = inferParserType<typeof RELATIONSHIP_LIST_PARSERS>;

export const RELATIONSHIP_LIST_DEFAULT_CRITERIA: RelationshipListCriteria = {
  sort: RELATIONSHIP_LIST_QUERY.sortDefault,
};

export type RelationshipListSort = (typeof RELATIONSHIP_LIST_QUERY.sortOptions)[number];

type RelationshipListResetPatch = Record<keyof RelationshipListQueryState, null>;

type RelationshipNoResultsReason = "filters" | "search" | "searchAndFilters";

export const RELATIONSHIP_LIST_RESET = {
  advanced: {
    relBook: null,
    relCanon: null,
    relStatus: [],
    relType: [],
  },
  all: {
    relBook: null,
    relCanon: null,
    relCat: null,
    relQ: null,
    relSort: null,
    relStatus: null,
    relType: null,
  },
  criteria: {
    relBook: null,
    relCanon: null,
    relCat: null,
    relQ: null,
    relStatus: null,
    relType: null,
  },
} satisfies {
  advanced: RelationshipAdvancedFilters;
  all: RelationshipListResetPatch;
  criteria: Omit<RelationshipListResetPatch, "relSort">;
};

export function countRelationshipAdvancedFilters(filters: RelationshipAdvancedFilters): number {
  return [
    filters.relBook !== null,
    filters.relCanon !== null,
    filters.relStatus.length > 0,
    filters.relType.length > 0,
  ].filter(Boolean).length;
}

const relationshipFieldsDimension = filterFieldsDimension<RelationshipAdvancedFilters>;

const RELATIONSHIP_PANEL_DIMENSIONS: readonly FilterDimension<RelationshipAdvancedFilters>[] = [
  relationshipFieldsDimension({ id: "type", keys: ["relType"] }),
  relationshipFieldsDimension({ id: "status", keys: ["relStatus"] }),
  relationshipFieldsDimension({ id: "canonical", keys: ["relCanon"] }),
];

export function countRelationshipPanelFilters(filters: RelationshipAdvancedFilters): number {
  return countActiveDimensions(
    filters,
    RELATIONSHIP_LIST_RESET.advanced,
    RELATIONSHIP_PANEL_DIMENSIONS,
  );
}

export function hasActiveRelationshipCriteria(state: RelationshipListQueryState): boolean {
  return (
    toRelationshipSearch(state.relQ) !== "" ||
    state.relCat.length > 0 ||
    countRelationshipAdvancedFilters(state) > 0
  );
}

export function hasRelationshipListState(state: RelationshipListQueryState): boolean {
  return (
    state.relQ !== "" ||
    state.relSort !== RELATIONSHIP_LIST_QUERY.sortDefault ||
    state.relCat.length > 0 ||
    countRelationshipAdvancedFilters(state) > 0
  );
}

export function isRelationshipSearchTooShort(query: string): boolean {
  const search = normalizeSearch(query) ?? "";
  return search.length > 0 && search.length < CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMin;
}

export function toRelationshipAdvancedFilters(
  state: RelationshipListQueryState,
): RelationshipAdvancedFilters {
  return {
    relBook: state.relBook,
    relCanon: state.relCanon,
    relStatus: state.relStatus,
    relType: state.relType,
  };
}

export function toRelationshipListCriteria(
  state: RelationshipListQueryState,
): RelationshipListCriteria {
  const search = toRelationshipSearch(state.relQ);

  return {
    sort: state.relSort,
    ...(search === "" ? {} : { q: search }),
    ...(state.relCat.length === 0 ? {} : { categories: state.relCat }),
    ...(state.relType.length === 0 ? {} : { relationshipTypes: state.relType }),
    ...(state.relStatus.length === 0 ? {} : { statuses: state.relStatus }),
    ...(state.relCanon === null ? {} : { isCanonical: state.relCanon }),
    ...(state.relBook === null ? {} : { bookId: state.relBook }),
  };
}

export function toRelationshipListSort(value: string): RelationshipListSort {
  return (
    RELATIONSHIP_LIST_QUERY.sortOptions.find((option) => option === value) ??
    RELATIONSHIP_LIST_QUERY.sortDefault
  );
}

export function toRelationshipNoResultsReason(
  state: RelationshipListQueryState,
): RelationshipNoResultsReason {
  if (toRelationshipSearch(state.relQ) === "") return "filters";
  const hasFilters = state.relCat.length > 0 || countRelationshipAdvancedFilters(state) > 0;
  return hasFilters ? "searchAndFilters" : "search";
}

export function toRelationshipSearch(query: string): string {
  const search = normalizeSearch(query) ?? "";
  const isCommittable =
    search.length >= CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMin &&
    search.length <= CHARACTER_RELATIONSHIP_LIST_LIMITS.searchMax;
  return isCommittable ? search : "";
}

export function toScopedRelationshipListState({
  scope,
  state,
}: {
  scope: RelationshipScope;
  state: RelationshipListQueryState;
}): RelationshipListQueryState {
  return scope.kind === "character" ? state : { ...state, relBook: null };
}
