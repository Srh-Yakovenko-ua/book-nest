import type { FilterDimension } from "@/lib/filters/count-active-dimensions";

import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";

import type { ListDetailQueryState } from "./list-detail-query";

import { activeListQuickFilter, listDetailStatusPatch } from "./list-quick-filters";

export type ListDetailAdvancedFilterValues = Pick<
  ListDetailQueryState,
  "author" | "bookType" | "format" | "genre" | "inQueue" | "isFavorite" | "owner" | "status"
>;

export const LIST_DETAIL_ADVANCED_FILTER_DEFAULTS: ListDetailAdvancedFilterValues = {
  author: [],
  bookType: null,
  format: [],
  genre: [],
  inQueue: null,
  isFavorite: null,
  owner: [],
  status: [],
};

const listDetailFieldsDimension = filterFieldsDimension<ListDetailAdvancedFilterValues>;

const LIST_DETAIL_ADVANCED_FILTER_DIMENSIONS: {
  all: readonly FilterDimension<ListDetailAdvancedFilterValues>[];
  ownedByQuickPreset: ReadonlySet<string>;
} = {
  all: [
    listDetailFieldsDimension({ id: "status", keys: ["status"] }),
    listDetailFieldsDimension({ id: "owner", keys: ["owner"] }),
    listDetailFieldsDimension({ id: "format", keys: ["format"] }),
    listDetailFieldsDimension({ id: "genre", keys: ["genre"] }),
    listDetailFieldsDimension({ id: "author", keys: ["author"] }),
    listDetailFieldsDimension({ id: "bookType", keys: ["bookType"] }),
    listDetailFieldsDimension({ id: "inQueue", keys: ["inQueue"] }),
    listDetailFieldsDimension({ id: "isFavorite", keys: ["isFavorite"] }),
  ],
  ownedByQuickPreset: new Set(["bookType", "inQueue", "isFavorite", "status"]),
};

export function countListDetailAdvancedFilters(state: ListDetailQueryState): number {
  const { all, ownedByQuickPreset } = LIST_DETAIL_ADVANCED_FILTER_DIMENSIONS;
  const dimensions =
    activeListQuickFilter(state) === null
      ? all
      : all.filter((dimension) => !ownedByQuickPreset.has(dimension.id));
  return countActiveDimensions(
    listDetailAdvancedFilterValuesOf(state),
    LIST_DETAIL_ADVANCED_FILTER_DEFAULTS,
    dimensions,
  );
}

export function listDetailAdvancedFilterValuesOf(
  state: ListDetailQueryState,
): ListDetailAdvancedFilterValues {
  return {
    author: state.author,
    bookType: state.bookType,
    format: state.format,
    genre: state.genre,
    inQueue: state.inQueue,
    isFavorite: state.isFavorite,
    owner: state.owner,
    status: state.status,
  };
}

export function toListDetailAdvancedFilterPatch(values: ListDetailAdvancedFilterValues) {
  return {
    author: values.author.length === 0 ? null : values.author,
    bookType: values.bookType,
    format: values.format.length === 0 ? null : values.format,
    genre: values.genre.length === 0 ? null : values.genre,
    inQueue: values.inQueue,
    isFavorite: values.isFavorite,
    owner: values.owner.length === 0 ? null : values.owner,
    ...listDetailStatusPatch(values.status),
  };
}
