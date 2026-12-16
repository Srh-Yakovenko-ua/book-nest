import type { FilterDimension } from "@/lib/filters/count-active-dimensions";

import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";
import { isRangeValid, validRangeOrAny } from "@/lib/filters/range-validation";

import type { LibraryQueryState, LibraryScope } from "./library-query";

import { scopedQuickFilter } from "./library-quick-filters";

export type LibraryAdvancedFilterValues = Pick<
  LibraryQueryState,
  | "ageCategory"
  | "author"
  | "bookType"
  | "format"
  | "genre"
  | "hasCover"
  | "language"
  | "owner"
  | "pagesMax"
  | "pagesMin"
  | "publisher"
  | "ratingMax"
  | "ratingMin"
  | "status"
  | "tag"
  | "yearMax"
  | "yearMin"
>;

export const LIBRARY_ADVANCED_FILTER_DEFAULTS: LibraryAdvancedFilterValues = {
  ageCategory: [],
  author: [],
  bookType: null,
  format: [],
  genre: [],
  hasCover: null,
  language: [],
  owner: [],
  pagesMax: null,
  pagesMin: null,
  publisher: [],
  ratingMax: null,
  ratingMin: null,
  status: [],
  tag: [],
  yearMax: null,
  yearMin: null,
};

const libraryFieldsDimension = filterFieldsDimension<LibraryAdvancedFilterValues>;

const LIBRARY_ADVANCED_FILTER_DIMENSIONS: {
  all: readonly FilterDimension<LibraryAdvancedFilterValues>[];
  ownedByQuickPreset: ReadonlySet<string>;
} = {
  all: [
    libraryFieldsDimension({ id: "status", keys: ["status"] }),
    libraryFieldsDimension({ id: "owner", keys: ["owner"] }),
    libraryFieldsDimension({ id: "format", keys: ["format"] }),
    libraryFieldsDimension({ id: "genre", keys: ["genre"] }),
    libraryFieldsDimension({ id: "tag", keys: ["tag"] }),
    libraryFieldsDimension({ id: "ageCategory", keys: ["ageCategory"] }),
    libraryFieldsDimension({ id: "language", keys: ["language"] }),
    libraryFieldsDimension({ id: "author", keys: ["author"] }),
    libraryFieldsDimension({ id: "publisher", keys: ["publisher"] }),
    libraryFieldsDimension({ id: "bookType", keys: ["bookType"] }),
    libraryFieldsDimension({ id: "rating", keys: ["ratingMin", "ratingMax"] }),
    libraryFieldsDimension({ id: "year", keys: ["yearMin", "yearMax"] }),
    libraryFieldsDimension({ id: "pages", keys: ["pagesMin", "pagesMax"] }),
    libraryFieldsDimension({ id: "cover", keys: ["hasCover"] }),
  ],
  ownedByQuickPreset: new Set(["bookType", "owner", "status"]),
};

export function countLibraryAdvancedFilters(state: LibraryQueryState, scope: LibraryScope): number {
  const { all, ownedByQuickPreset } = LIBRARY_ADVANCED_FILTER_DIMENSIONS;
  const dimensions =
    scopedQuickFilter(state, scope) === null
      ? all
      : all.filter((dimension) => !ownedByQuickPreset.has(dimension.id));
  return countActiveDimensions(
    libraryAdvancedFilterValuesOf(state),
    LIBRARY_ADVANCED_FILTER_DEFAULTS,
    dimensions,
  );
}

export function isLibraryAdvancedFilterValid(values: LibraryAdvancedFilterValues): boolean {
  return [
    { from: values.ratingMin, to: values.ratingMax },
    { from: values.yearMin, to: values.yearMax },
    { from: values.pagesMin, to: values.pagesMax },
  ].every((range) => isRangeValid(range));
}

export function libraryAdvancedFilterValuesOf(
  state: LibraryQueryState,
): LibraryAdvancedFilterValues {
  const rating = validRangeOrAny({ from: state.ratingMin, to: state.ratingMax });
  return {
    ageCategory: state.ageCategory,
    author: state.author,
    bookType: state.bookType,
    format: state.format,
    genre: state.genre,
    hasCover: state.hasCover,
    language: state.language,
    owner: state.owner,
    pagesMax: state.pagesMax,
    pagesMin: state.pagesMin,
    publisher: state.publisher,
    ratingMax: rating.to,
    ratingMin: rating.from,
    status: state.status,
    tag: state.tag,
    yearMax: state.yearMax,
    yearMin: state.yearMin,
  };
}

export function toLibraryAdvancedFilterPatch(values: LibraryAdvancedFilterValues) {
  return {
    ageCategory: values.ageCategory.length === 0 ? null : values.ageCategory,
    author: values.author.length === 0 ? null : values.author,
    bookType: values.bookType,
    format: values.format.length === 0 ? null : values.format,
    genre: values.genre.length === 0 ? null : values.genre,
    hasCover: values.hasCover,
    language: values.language.length === 0 ? null : values.language,
    owner: values.owner.length === 0 ? null : values.owner,
    pagesMax: values.pagesMax,
    pagesMin: values.pagesMin,
    publisher: values.publisher.length === 0 ? null : values.publisher,
    ratingMax: values.ratingMax,
    ratingMin: values.ratingMin,
    status: values.status.length === 0 ? null : values.status,
    tag: values.tag.length === 0 ? null : values.tag,
    yearMax: values.yearMax,
    yearMin: values.yearMin,
  };
}
