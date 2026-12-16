import { BOOK_RATING, type Nullable } from "@app/shared";
import {
  type inferParserType,
  parseAsArrayOf,
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
} from "nuqs/server";
import { z } from "zod";

import type { BooksControllerListParams } from "@/shared/api/generated/model";

import { isInvertedRange } from "@/lib/filters/range-validation";
import { parseAsSchema } from "@/lib/parse-as-schema";
import {
  BooksControllerListAgeCategoryItem,
  BooksControllerListBookType,
  BooksControllerListFormatItem,
  BooksControllerListLanguageItem,
  BooksControllerListOwnerItem,
  BooksControllerListPublisherPresence,
  BooksControllerListSort,
  BooksControllerListStatusItem,
} from "@/shared/api/generated/model";

export const LIBRARY_PAGE_SIZE = 24;
export const LIBRARY_SORT_DEFAULT = BooksControllerListSort.created_desc;
export const LIBRARY_VIEW_DEFAULT = "grid";

export const LIBRARY_VIEW_MODES = ["grid", "list"] as const;
export type LibraryViewMode = (typeof LIBRARY_VIEW_MODES)[number];

export const LIBRARY_SCOPES = ["all", "my", "favorites"] as const;
export type LibraryScope = (typeof LIBRARY_SCOPES)[number];

export const LIBRARY_OWNERSHIP_SCOPE = [
  BooksControllerListOwnerItem.owned,
  BooksControllerListOwnerItem.lent_to_someone,
  BooksControllerListOwnerItem.borrowed_from_someone,
] as const satisfies readonly BooksControllerListOwnerItem[];

const LIBRARY_OWNERSHIP_SCOPE_SET: ReadonlySet<BooksControllerListOwnerItem> = new Set(
  LIBRARY_OWNERSHIP_SCOPE,
);

export const LIBRARY_SORT_ORDER = Object.values(BooksControllerListSort);

export const LIBRARY_STATUS_VALUES = Object.values(BooksControllerListStatusItem);
export const LIBRARY_OWNER_VALUES = Object.values(BooksControllerListOwnerItem);
export const LIBRARY_FORMAT_VALUES = Object.values(BooksControllerListFormatItem);
export const LIBRARY_AGE_CATEGORY_VALUES = Object.values(BooksControllerListAgeCategoryItem);
export const LIBRARY_LANGUAGE_VALUES = Object.values(BooksControllerListLanguageItem);
export const LIBRARY_BOOK_TYPE_VALUES = Object.values(BooksControllerListBookType);
export const LIBRARY_PUBLISHER_PRESENCE_VALUES = Object.values(
  BooksControllerListPublisherPresence,
);
export const LIBRARY_PUBLISHER_PRESENCE_DEFAULT = BooksControllerListPublisherPresence.all;
export const LIBRARY_PUBLISHER_PRESENCE_MISSING = BooksControllerListPublisherPresence.missing;
const sortValues = Object.values(BooksControllerListSort);
const LIBRARY_RANGE_KEYS = [
  "rating",
  "year",
  "pages",
] as const satisfies readonly LibraryRangeKey[];

const libraryRatingBoundSchema = z.coerce
  .number()
  .min(BOOK_RATING.min)
  .max(BOOK_RATING.max)
  .multipleOf(BOOK_RATING.step);

export const libraryQueryParsers = {
  ageCategory: parseAsArrayOf(parseAsStringLiteral(LIBRARY_AGE_CATEGORY_VALUES)).withDefault([]),
  author: parseAsArrayOf(parseAsString).withDefault([]),
  bookType: parseAsStringLiteral(LIBRARY_BOOK_TYPE_VALUES),
  format: parseAsArrayOf(parseAsStringLiteral(LIBRARY_FORMAT_VALUES)).withDefault([]),
  genre: parseAsArrayOf(parseAsString).withDefault([]),
  hasCover: parseAsBoolean,
  hasRating: parseAsBoolean,
  isFavorite: parseAsBoolean,
  language: parseAsArrayOf(parseAsStringLiteral(LIBRARY_LANGUAGE_VALUES)).withDefault([]),
  owner: parseAsArrayOf(parseAsStringLiteral(LIBRARY_OWNER_VALUES)).withDefault([]),
  pagesMax: parseAsInteger,
  pagesMin: parseAsInteger,
  publisher: parseAsArrayOf(parseAsString).withDefault([]),
  publisherPresence: parseAsStringLiteral(LIBRARY_PUBLISHER_PRESENCE_VALUES).withDefault(
    LIBRARY_PUBLISHER_PRESENCE_DEFAULT,
  ),
  q: parseAsString.withDefault(""),
  ratingMax: parseAsSchema(libraryRatingBoundSchema),
  ratingMin: parseAsSchema(libraryRatingBoundSchema),
  sort: parseAsStringLiteral(sortValues).withDefault(LIBRARY_SORT_DEFAULT),
  status: parseAsArrayOf(parseAsStringLiteral(LIBRARY_STATUS_VALUES)).withDefault([]),
  tag: parseAsArrayOf(parseAsString).withDefault([]),
  view: parseAsStringLiteral(LIBRARY_VIEW_MODES).withDefault(LIBRARY_VIEW_DEFAULT),
  yearMax: parseAsInteger,
  yearMin: parseAsInteger,
};

export const favoritesQueryParsers = {
  ...libraryQueryParsers,
  sort: parseAsStringLiteral(sortValues).withDefault(BooksControllerListSort.favorite_added_desc),
};

export type LibraryListParams = Omit<BooksControllerListParams, "pageNumber">;

export type LibraryPublisherContext = {
  publisherId: string;
};

export type LibraryQueryState = inferParserType<typeof libraryQueryParsers>;

export type LibraryRangeFlags = {
  pages: boolean;
  rating: boolean;
  year: boolean;
};

export type LibraryRangeKey = keyof LibraryRangeFlags;

type LibraryRangeSource = {
  pagesMax?: Nullable<number>;
  pagesMin?: Nullable<number>;
  ratingMax?: Nullable<number>;
  ratingMin?: Nullable<number>;
  yearMax?: Nullable<number>;
  yearMin?: Nullable<number>;
};

export function hasActiveLibraryFilters(state: LibraryQueryState): boolean {
  return (
    state.status.length > 0 ||
    state.owner.length > 0 ||
    state.format.length > 0 ||
    state.genre.length > 0 ||
    state.tag.length > 0 ||
    state.author.length > 0 ||
    state.publisher.length > 0 ||
    state.publisherPresence !== LIBRARY_PUBLISHER_PRESENCE_DEFAULT ||
    state.ageCategory.length > 0 ||
    state.language.length > 0 ||
    state.bookType !== null ||
    state.isFavorite !== null ||
    state.hasCover !== null ||
    state.hasRating !== null ||
    state.ratingMin !== null ||
    state.ratingMax !== null ||
    state.yearMin !== null ||
    state.yearMax !== null ||
    state.pagesMin !== null ||
    state.pagesMax !== null
  );
}

export function hasActiveLibrarySearch(state: LibraryQueryState): boolean {
  return state.q.trim() !== "";
}

export function invertedLibraryRanges(source: LibraryRangeSource): LibraryRangeKey[] {
  const flags = libraryRangeFlags(source);
  return LIBRARY_RANGE_KEYS.filter((key) => flags[key]);
}

export function invertedRangesReset(
  source: LibraryRangeSource,
): Partial<Record<keyof LibraryRangeSource, null>> {
  const flags = libraryRangeFlags(source);
  return {
    ...(flags.pages ? { pagesMax: null, pagesMin: null } : {}),
    ...(flags.rating ? { ratingMax: null, ratingMin: null } : {}),
    ...(flags.year ? { yearMax: null, yearMin: null } : {}),
  };
}

export function isLibraryRangeValid(source: LibraryRangeSource): boolean {
  const { pages, rating, year } = libraryRangeFlags(source);
  return !pages && !rating && !year;
}

export function libraryListParams(overrides: Partial<LibraryListParams> = {}): LibraryListParams {
  return {
    ageCategory: [],
    author: [],
    format: [],
    genre: [],
    language: [],
    owner: [],
    pageSize: LIBRARY_PAGE_SIZE,
    publisher: [],
    status: [],
    tag: [],
    ...overrides,
  };
}

export function libraryRangeFlags(source: LibraryRangeSource): LibraryRangeFlags {
  return {
    pages: isInvertedRange({ from: source.pagesMin, to: source.pagesMax }),
    rating: isInvertedRange({ from: source.ratingMin, to: source.ratingMax }),
    year: isInvertedRange({ from: source.yearMin, to: source.yearMax }),
  };
}

export function scopedLibraryState(
  state: LibraryQueryState,
  scope: LibraryScope,
): LibraryQueryState {
  const allowedOwners: ReadonlySet<BooksControllerListOwnerItem> = new Set(
    scopedOwnerValues(scope),
  );
  return {
    ...state,
    isFavorite: scope === "favorites" ? null : state.isFavorite,
    owner: state.owner.filter((value) => allowedOwners.has(value)),
  };
}

export function scopedOwnerValues(scope: LibraryScope): BooksControllerListOwnerItem[] {
  if (scope === "my") {
    return LIBRARY_OWNER_VALUES.filter((value) => LIBRARY_OWNERSHIP_SCOPE_SET.has(value));
  }
  return LIBRARY_OWNER_VALUES;
}

export function toLibraryListParams(
  source: LibraryQueryState,
  scope: LibraryScope,
  context?: LibraryPublisherContext,
): LibraryListParams {
  const state = context === undefined ? source : withoutPublisherFilters(source);
  const search = state.q.trim();
  const isFavorite = resolveIsFavoriteParam(state, scope);

  return {
    ageCategory: state.ageCategory,
    author: state.author,
    format: state.format,
    genre: state.genre,
    language: state.language,
    owner: scopedOwner(state.owner, scope),
    pageSize: LIBRARY_PAGE_SIZE,
    publisher: context === undefined ? state.publisher : [context.publisherId],
    sort: state.sort,
    status: state.status,
    tag: state.tag,
    ...(search === "" ? {} : { q: search }),
    ...(context === undefined ? {} : { searchPublisher: String(false) }),
    ...(state.bookType === null ? {} : { bookType: state.bookType }),
    ...(state.publisherPresence === LIBRARY_PUBLISHER_PRESENCE_DEFAULT
      ? {}
      : { publisherPresence: state.publisherPresence }),
    ...(isFavorite === undefined ? {} : { isFavorite }),
    ...(state.hasCover === null ? {} : { hasCover: String(state.hasCover) }),
    ...(state.hasRating === null ? {} : { hasRating: String(state.hasRating) }),
    ...(state.ratingMin === null ? {} : { ratingMin: state.ratingMin }),
    ...(state.ratingMax === null ? {} : { ratingMax: state.ratingMax }),
    ...(state.yearMin === null ? {} : { yearMin: state.yearMin }),
    ...(state.yearMax === null ? {} : { yearMax: state.yearMax }),
    ...(state.pagesMin === null ? {} : { pagesMin: state.pagesMin }),
    ...(state.pagesMax === null ? {} : { pagesMax: state.pagesMax }),
  };
}

export function withoutPublisherFilters(state: LibraryQueryState): LibraryQueryState {
  return { ...state, publisher: [], publisherPresence: LIBRARY_PUBLISHER_PRESENCE_DEFAULT };
}

function resolveIsFavoriteParam(state: LibraryQueryState, scope: LibraryScope): string | undefined {
  if (scope === "favorites") return "true";
  if (state.isFavorite === null) return undefined;
  return String(state.isFavorite);
}

function scopedOwner(
  owner: BooksControllerListOwnerItem[],
  scope: LibraryScope,
): BooksControllerListOwnerItem[] {
  if (scope !== "my") return owner;
  const intersection = owner.filter((value) => LIBRARY_OWNERSHIP_SCOPE_SET.has(value));
  return intersection.length === 0 ? [...LIBRARY_OWNERSHIP_SCOPE] : intersection;
}

export const LIBRARY_FILTERS_RESET = {
  ageCategory: null,
  author: null,
  bookType: null,
  format: null,
  genre: null,
  hasCover: null,
  hasRating: null,
  isFavorite: null,
  language: null,
  owner: null,
  pagesMax: null,
  pagesMin: null,
  publisher: null,
  publisherPresence: null,
  ratingMax: null,
  ratingMin: null,
  status: null,
  tag: null,
  yearMax: null,
  yearMin: null,
} satisfies Partial<Record<keyof LibraryQueryState, null>>;
