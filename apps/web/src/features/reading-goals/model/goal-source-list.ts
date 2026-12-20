import type { ReadingGoalView } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

export const GOAL_SOURCE_TRASH_HREF = "/trash?type=book_list";

export type GoalListSource =
  | { id: string; kind: "active"; name: string }
  | { kind: "missing" }
  | { kind: "named"; name: string }
  | { kind: "none" }
  | { kind: "trashed"; name?: string };

export function goalSourceList({
  list,
  sourceListState,
}: Pick<ReadingGoalView, "list" | "sourceListState">): GoalListSource {
  switch (sourceListState) {
    case "active":
      return list === null ? { kind: "none" } : { id: list.id, kind: "active", name: list.name };
    case "missing":
      return { kind: "missing" };
    case "trashed":
      return { kind: "trashed", name: list?.name };
    case "unavailable":
    case undefined:
      return list === null ? { kind: "none" } : { kind: "named", name: list.name };
    default:
      return assertNever(sourceListState);
  }
}
