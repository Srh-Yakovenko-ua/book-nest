import type { GraphPersonLines } from "../../model/workspace/graph-workspace-params";

export function focusGraphPersonLinesControl(lines: GraphPersonLines): void {
  const control = document.querySelector<HTMLElement>("[data-graph-person-lines]");
  if (control === null) return;
  const option = control.querySelector<HTMLElement>(`[data-value="${lines}"]`);
  (option ?? control).focus();
}
