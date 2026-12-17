import type { Nullable, ReadingGoalListItem } from "@app/shared";

import type { CollectionPresence } from "@/lib/collection-presence";
import type { ContentActivity, EmptyReason, ResolvedContentState } from "@/lib/content-state";

import { assertNever } from "@/lib/assert-never";

import type { GoalsStatus } from "./goals-query";

export type GoalsCatalogContent =
  | { activity: ContentActivity; goals: ReadingGoalListItem[]; kind: "goals" }
  | { kind: "empty" }
  | { kind: "error" }
  | { kind: "filtered-empty"; status: GoalsStatus }
  | { kind: "loading" }
  | { kind: "no-goals-filtered"; status: GoalsStatus };

type GoalsCatalogSnapshot = {
  goals: ReadingGoalListItem[];
  presence: CollectionPresence;
  state: ResolvedContentState;
  status: Nullable<GoalsStatus>;
};

export function resolveGoalsCatalogContent({
  goals,
  presence,
  state: { activity, base },
  status,
}: GoalsCatalogSnapshot): GoalsCatalogContent {
  switch (base.kind) {
    case "empty":
      return resolveEmptyGoals({ presence, reason: base.reason, status });
    case "error":
    case "restricted":
    case "unavailable":
      return { kind: "error" };
    case "loading":
      return { kind: "loading" };
    case "ready":
      return { activity, goals, kind: "goals" };
    default:
      return assertNever(base);
  }
}

function resolveEmptyGoals({
  presence,
  reason,
  status,
}: {
  presence: CollectionPresence;
  reason: EmptyReason;
  status: Nullable<GoalsStatus>;
}): GoalsCatalogContent {
  if (status === null) return { kind: "empty" };
  if (reason === "initial") return { kind: "no-goals-filtered", status };
  return presence.kind === "pending" ? { kind: "loading" } : { kind: "filtered-empty", status };
}
