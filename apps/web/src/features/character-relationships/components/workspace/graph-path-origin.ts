import type { Nullable } from "@app/shared";

import type { GraphPathOrigin } from "../../model/workspace/use-graph-workspace-state";

export function findGraphPathOrigin(origin: Nullable<GraphPathOrigin>): Nullable<HTMLElement> {
  if (origin === null) return null;
  return document.querySelector<HTMLElement>(`[data-graph-path-origin="${origin}"]`);
}
