import type {
  CharacterBookExploreSummaryView,
  CharacterExploreSummaryView,
  Nullable,
} from "@app/shared";
import type { UseQueryResult } from "@tanstack/react-query";

import type { CharacterRailScope } from "./character-rail-scope";

import { exploreSummaryOfBook } from "./character-explore-summary";

export type CharacterExploreSummaryQuery = Pick<
  UseQueryResult<CharacterExploreSummaryView>,
  "data" | "isError" | "isFetching" | "refetch"
>;

type CharacterExploreState<T> =
  { kind: "error"; onRetry: () => void } | { kind: "pending" } | { kind: "ready"; value: T };

export function bookExploreStateOf({
  bookId,
  query,
}: {
  bookId: string;
  query: CharacterExploreSummaryQuery;
}): CharacterExploreState<CharacterBookExploreSummaryView> {
  const summary = query.data;
  return exploreStateOf({
    query,
    value: summary === undefined ? null : exploreSummaryOfBook({ bookId, summary }),
  });
}

export function scopedExploreStateOf({
  query,
  scope,
}: {
  query: CharacterExploreSummaryQuery;
  scope: CharacterRailScope;
}): CharacterExploreState<readonly CharacterBookExploreSummaryView[]> {
  if (scope.kind === "global") return exploreStateOf({ query, value: query.data?.books ?? null });

  const state = bookExploreStateOf({ bookId: scope.appearance.bookId, query });
  return state.kind === "ready" ? { kind: "ready", value: [state.value] } : state;
}

function exploreStateOf<T>({
  query,
  value,
}: {
  query: CharacterExploreSummaryQuery;
  value: Nullable<T>;
}): CharacterExploreState<T> {
  if (value !== null) return { kind: "ready", value };
  const hasSettled = query.isError || query.data !== undefined;
  if (query.isFetching || !hasSettled) return { kind: "pending" };
  return { kind: "error", onRetry: () => void query.refetch() };
}
