import type { Nullable, ReadingGoalListItem } from "@app/shared";

import type { InfiniteScrollState } from "@/hooks/use-infinite-scroll-sentinel";
import type { CollectionPresence } from "@/lib/collection-presence";

import { assertNever } from "@/lib/assert-never";

import type { GoalsStatus } from "./goals-query";

import { resolveGoalCursorContent } from "./goal-cursor-content";

export type GoalsCatalogContent =
  | { footer: InfiniteScrollState; goals: ReadingGoalListItem[]; kind: "goals" }
  | { kind: "empty" }
  | { kind: "error" }
  | { kind: "filtered-empty"; status: GoalsStatus }
  | { kind: "loading" }
  | { kind: "no-goals-filtered"; status: GoalsStatus };

type GoalsCatalogSnapshot = {
  goals: ReadingGoalListItem[];
  hasNextPage: boolean;
  isError: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  isPending: boolean;
  presence: CollectionPresence;
  status: Nullable<GoalsStatus>;
};

export function resolveGoalsCatalogContent({
  goals,
  presence,
  status,
  ...cursor
}: GoalsCatalogSnapshot): GoalsCatalogContent {
  const content = resolveGoalCursorContent({ ...cursor, items: goals });

  if (content.kind === "items") {
    return { footer: content.footer, goals: content.items, kind: "goals" };
  }
  if (content.kind === "empty") {
    return status === null ? { kind: "empty" } : resolveFilteredEmpty({ presence, status });
  }
  return content;
}

function resolveFilteredEmpty({
  presence,
  status,
}: {
  presence: CollectionPresence;
  status: GoalsStatus;
}): GoalsCatalogContent {
  switch (presence.kind) {
    case "error":
      return { kind: "filtered-empty", status };
    case "pending":
      return { kind: "loading" };
    case "ready":
      return presence.total === 0
        ? { kind: "no-goals-filtered", status }
        : { kind: "filtered-empty", status };
    default:
      return assertNever(presence);
  }
}
