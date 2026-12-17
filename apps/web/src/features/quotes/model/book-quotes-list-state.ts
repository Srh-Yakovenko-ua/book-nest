import type { QuoteView } from "@app/shared";

import type {
  ContentActivity,
  ContentBase,
  ContentQuerySource,
  EmptyReason,
  ResolvedContentState,
} from "@/lib/content-state";
import type { InfiniteScrollState } from "@/lib/infinite-scroll-state";

import { assertNever } from "@/lib/assert-never";
import { resolveContentState, toContentRequest } from "@/lib/content-state";

export type BookQuotesContentState = {
  content: ResolvedContentState;
  state: BookQuotesListState;
};

export type BookQuotesEmptyReason = "book" | "combined" | "filters" | "search";

export type BookQuotesListState =
  | {
      allShown: boolean;
      canLoadMore: boolean;
      isRefreshing: boolean;
      kind: "ready";
      nextPage: InfiniteScrollState;
      quotes: QuoteView[];
    }
  | { kind: "empty"; reason: BookQuotesEmptyReason }
  | { kind: "error" }
  | { kind: "loading" };

type BookQuotesContentStateInput = {
  criteria: { hasFilters: boolean; hasSearch: boolean };
  list: BookQuotesListSnapshot;
};

type BookQuotesListSnapshot = ContentQuerySource & {
  data: undefined | { pages: { items: QuoteView[] }[] };
};

export function bookQuotesContentState({
  criteria,
  list,
}: BookQuotesContentStateInput): BookQuotesContentState {
  const quotes = (list.data?.pages ?? []).flatMap((page) => page.items);
  const content = resolveContentState({
    base: "unknown",
    criteria,
    loadedCount: list.data === undefined ? undefined : quotes.length,
    pageCount: list.data?.pages.length,
    request: toContentRequest(list),
  });

  return {
    content,
    state: bookQuotesListState({ activity: content.activity, base: content.base, quotes }),
  };
}

function bookQuotesEmptyReason(reason: EmptyReason): BookQuotesEmptyReason {
  switch (reason) {
    case "combined":
    case "filters":
    case "search":
      return reason;
    case "contextual":
    case "initial":
    case "neutral":
      return "book";
    default:
      return assertNever(reason);
  }
}

function bookQuotesListState({
  activity,
  base,
  quotes,
}: {
  activity: ContentActivity;
  base: ContentBase;
  quotes: QuoteView[];
}): BookQuotesListState {
  switch (base.kind) {
    case "empty":
      return { kind: "empty", reason: bookQuotesEmptyReason(base.reason) };
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      return {
        allShown: activity.allShown,
        canLoadMore: activity.canLoadMore,
        isRefreshing: activity.update === "updating-criteria",
        kind: "ready",
        nextPage: activity.pagination,
        quotes,
      };
    default:
      return assertNever(base);
  }
}
