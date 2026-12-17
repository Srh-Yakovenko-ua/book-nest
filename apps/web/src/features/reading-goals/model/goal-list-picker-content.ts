import type { CustomListCard } from "@app/shared";

import type { ListsListParams } from "@/features/lists";
import type { ContentRequest } from "@/lib/content-state";
import type { InfiniteScrollState } from "@/lib/infinite-scroll-state";

import { LIST_SORT_DEFAULT, LISTS_PAGE_SIZE } from "@/features/lists";
import { assertNever } from "@/lib/assert-never";
import { resolveContentState } from "@/lib/content-state";
import { ListsControllerSearchFillItem } from "@/shared/api/generated/model";

export type GoalListPickerContent =
  | {
      canLoadMore: boolean;
      footer: InfiniteScrollState;
      kind: "lists";
      lists: CustomListCard[];
    }
  | { kind: "error" }
  | { kind: "loading" }
  | { kind: "no-lists" }
  | { kind: "no-matches" };

type GoalListPickerSnapshot = {
  lists: CustomListCard[] | undefined;
  pageCount: number | undefined;
  request: ContentRequest;
  search: string;
};

export function goalListPickerParams(search: string): ListsListParams {
  return {
    fill: [ListsControllerSearchFillItem.with_books],
    pageSize: LISTS_PAGE_SIZE,
    sort: LIST_SORT_DEFAULT,
    ...(search === "" ? {} : { search }),
  };
}

export function resolveGoalListPickerContent({
  lists,
  pageCount,
  request,
  search,
}: GoalListPickerSnapshot): GoalListPickerContent {
  const { activity, base } = resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: search !== "" },
    loadedCount: lists?.length,
    pageCount,
    request,
  });

  switch (base.kind) {
    case "empty":
      if (activity.refetchFailed) return { kind: "error" };
      return base.reason === "initial" ? { kind: "no-lists" } : { kind: "no-matches" };
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      if (lists === undefined) return { kind: "loading" };
      return {
        canLoadMore: activity.canLoadMore,
        footer: activity.pagination,
        kind: "lists",
        lists,
      };
    default:
      return assertNever(base);
  }
}
