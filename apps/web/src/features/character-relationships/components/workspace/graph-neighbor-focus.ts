import type { Nullable } from "@app/shared";

import type { GraphNeighborFocusKey } from "../../model/workspace/graph-panel-list-memory";

const NEIGHBOR_FOCUS = {
  heading: "[data-neighbor-heading]",
  panelBody: "[data-graph-panel-body]",
  row: "[data-neighbor-row]",
  trigger: "[data-neighbor-trigger]",
} as const;

export function focusGraphNeighborFallback({
  groupId,
  list,
}: {
  groupId: Nullable<string>;
  list: HTMLElement;
}): void {
  const triggers = findAll({ list, selector: NEIGHBOR_FOCUS.trigger });
  const target =
    triggers.find((trigger) => trigger.dataset.neighborTrigger === groupId) ??
    triggers[0] ??
    list.querySelector<HTMLElement>(NEIGHBOR_FOCUS.heading);
  target?.focus();
}

export function readGraphNeighborScrollTop(list: HTMLElement): number {
  return list.closest(NEIGHBOR_FOCUS.panelBody)?.scrollTop ?? 0;
}

export function restoreGraphNeighborFocus({
  focus,
  list,
  scrollTop,
}: {
  focus: GraphNeighborFocusKey;
  list: HTMLElement;
  scrollTop: number;
}): void {
  const body = list.closest(NEIGHBOR_FOCUS.panelBody);
  if (body !== null) body.scrollTop = scrollTop;
  const row = findAll({ list, selector: NEIGHBOR_FOCUS.row }).find(
    (element) =>
      element.dataset.neighborRow === focus.rowKey &&
      element.dataset.neighborGroup === focus.groupId,
  );
  if (row === undefined) {
    focusGraphNeighborFallback({ groupId: focus.groupId, list });
    return;
  }
  row.focus({ preventScroll: true });
}

function findAll({ list, selector }: { list: HTMLElement; selector: string }): HTMLElement[] {
  return [...list.querySelectorAll<HTMLElement>(selector)];
}
