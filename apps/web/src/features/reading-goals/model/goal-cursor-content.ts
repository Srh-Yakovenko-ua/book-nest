import type { ContentQuerySource, ResolvedContentState } from "@/lib/content-state";

import { assertNever } from "@/lib/assert-never";
import { resolveContentState, toContentRequest } from "@/lib/content-state";

export type GoalCursorContent<Item> = {
  items: Item[];
  shown: GoalCursorShown;
  state: ResolvedContentState;
};

type GoalCursorQuery<Item> = ContentQuerySource & {
  data: undefined | { pages: readonly { items: readonly Item[] }[] };
};

type GoalCursorShown =
  { count: number; kind: "complete" } | { count: number; kind: "partial" } | { kind: "unknown" };

export function goalCursorCounts(shown: GoalCursorShown): {
  filteredTotal?: number;
  loadedCount?: number;
} {
  switch (shown.kind) {
    case "complete":
      return { filteredTotal: shown.count, loadedCount: shown.count };
    case "partial":
      return { loadedCount: shown.count };
    case "unknown":
      return {};
    default:
      return assertNever(shown);
  }
}

export function resolveGoalCursorContent<Item>({
  hasFilters,
  query,
}: {
  hasFilters: boolean;
  query: GoalCursorQuery<Item>;
}): GoalCursorContent<Item> {
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const state = resolveContentState({
    base: "unknown",
    criteria: { hasFilters, hasSearch: false },
    loadedCount: query.data === undefined ? undefined : items.length,
    pageCount: query.data?.pages.length,
    request: toContentRequest(query),
  });

  return { items, shown: shownOf({ count: items.length, query, state }), state };
}

function shownOf({
  count,
  query,
  state,
}: {
  count: number;
  query: ContentQuerySource;
  state: ResolvedContentState;
}): GoalCursorShown {
  if (state.base.kind !== "ready") return { kind: "unknown" };
  const isComplete =
    query.hasNextPage === false && !query.isPlaceholderData && state.activity.pagination === "none";
  return isComplete ? { count, kind: "complete" } : { count, kind: "partial" };
}
