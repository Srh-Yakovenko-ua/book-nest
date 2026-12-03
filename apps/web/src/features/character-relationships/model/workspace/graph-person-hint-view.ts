import type { Nullable } from "@app/shared";

import type { GraphConnection } from "./graph-connections";
import type { GraphPersonHint } from "./graph-person-notices";

export type GraphPersonDismissedHints = Readonly<Record<GraphPersonHint, Nullable<string>>>;

export type GraphPersonHintDismissals = {
  dismissed: GraphPersonDismissedHints;
  onChange: (dismissed: GraphPersonDismissedHints) => void;
};

export type GraphPersonHintView = { kind: "dense" } | { kind: "select"; target: "another" | "any" };

export const NO_DISMISSED_PERSON_HINTS: GraphPersonDismissedHints = { dense: null, select: null };

export function dismissGraphPersonHint({
  dismissed,
  hint,
  scope,
}: {
  dismissed: GraphPersonDismissedHints;
  hint: GraphPersonHint;
  scope: string;
}): GraphPersonDismissedHints {
  return { ...dismissed, [hint]: scope };
}

export function toGraphPersonHintScope({
  bookId,
  rootId,
}: {
  bookId: string;
  rootId: string;
}): string {
  return `${bookId}:${rootId}`;
}

export function toGraphPersonHintView({
  dismissed,
  hint,
  lineConnections,
  rootId,
  scope,
}: {
  dismissed: GraphPersonDismissedHints;
  hint: Nullable<GraphPersonHint>;
  lineConnections: readonly Pick<GraphConnection, "sourceId" | "targetId">[];
  rootId: string;
  scope: string;
}): Nullable<GraphPersonHintView> {
  if (hint === null || dismissed[hint] === scope) return null;
  if (hint === "dense") return { kind: "dense" };
  const hasCenterLines = lineConnections.some(
    (connection) => connection.sourceId === rootId || connection.targetId === rootId,
  );
  return { kind: "select", target: hasCenterLines ? "another" : "any" };
}
