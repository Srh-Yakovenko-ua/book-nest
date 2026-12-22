import type { Nullable } from "@app/shared";

export type SelectionCheck =
  { dropped: Nullable<SelectionDrop>; kind: "settled" } | { kind: "checking" } | { kind: "failed" };

type SelectionDrop = "all" | "some";

export const UNCHANGED_SELECTION = {
  dropped: null,
  kind: "settled",
} as const satisfies SelectionCheck;

export function settledSelection({
  droppedCount,
  keptCount,
}: {
  droppedCount: number;
  keptCount: number;
}): SelectionCheck {
  if (droppedCount === 0) return UNCHANGED_SELECTION;
  return { dropped: keptCount === 0 ? "all" : "some", kind: "settled" };
}
