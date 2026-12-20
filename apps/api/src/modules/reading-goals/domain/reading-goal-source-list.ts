import type { Nullable, ReadingGoalSourceListState } from "@app/shared";

const INACTIVE_SOURCE_LIST_STATES: ReadonlySet<ReadingGoalSourceListState> = new Set([
  "missing",
  "trashed",
]);

type ReadingGoalSourceListInput = {
  list: Nullable<{ deletedAt: Nullable<Date> }>;
  sourceListPurgedAt: Nullable<Date>;
};

export function isReadingGoalSourceListActive(goal: ReadingGoalSourceListInput): boolean {
  return resolveReadingGoalSourceListState(goal) === "active";
}

export function isReadingGoalSourceListInactive(goal: ReadingGoalSourceListInput): boolean {
  return INACTIVE_SOURCE_LIST_STATES.has(resolveReadingGoalSourceListState(goal));
}

export function resolveReadingGoalSourceListState({
  list,
  sourceListPurgedAt,
}: ReadingGoalSourceListInput): ReadingGoalSourceListState {
  if (list !== null) {
    return list.deletedAt === null ? "active" : "trashed";
  }
  return sourceListPurgedAt === null ? "unavailable" : "missing";
}
