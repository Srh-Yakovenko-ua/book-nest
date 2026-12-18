import type { ListDetailQueryState } from "./list-detail-query";

import { LIST_BOOK_SORT_DEFAULT } from "./list-book-sort";
import { hasActiveListDetailFilters, hasActiveListDetailSearch } from "./list-detail-query";
import { activeListQuickFilter } from "./list-quick-filters";

export type ListBookReorder =
  | { canMoveDown: boolean; canMoveUp: boolean; kind: "movable" }
  | { kind: "hidden" }
  | { kind: "locked" };

export function isListDetailOrderView(state: ListDetailQueryState): boolean {
  if (state.sort !== LIST_BOOK_SORT_DEFAULT) return false;
  if (hasActiveListDetailSearch(state)) return false;
  if (hasActiveListDetailFilters(state)) return false;
  return activeListQuickFilter(state) === "all";
}

export function listBookReorder({
  bookCount,
  isFetching,
  position,
  state,
}: {
  bookCount: number;
  isFetching: boolean;
  position: number;
  state: ListDetailQueryState;
}): ListBookReorder {
  if (!isListDetailOrderView(state)) return { kind: "hidden" };
  if (isFetching) return { kind: "locked" };
  return {
    canMoveDown: position < bookCount,
    canMoveUp: position > 1,
    kind: "movable",
  };
}
