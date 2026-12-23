import type { Nullable } from "@app/shared";
import type { KeyboardEvent } from "react";

export function loopTabWhileNestedLayerPausesRadixTrap(event: KeyboardEvent<HTMLElement>) {
  const isPlainTab = event.key === "Tab" && !event.altKey && !event.ctrlKey && !event.metaKey;
  if (!isPlainTab) return;

  const container = event.currentTarget;
  const candidates = getTabbableCandidates(container);
  const first = findVisible({ candidates, container });
  const last = findVisible({ candidates: [...candidates].reverse(), container });
  if (first === undefined || last === undefined) return;

  const focused = document.activeElement;
  if (!event.shiftKey && focused === last) {
    event.preventDefault();
    focusAndSelect(first);
    return;
  }
  if (event.shiftKey && focused === first) {
    event.preventDefault();
    focusAndSelect(last);
  }
}

function findVisible({
  candidates,
  container,
}: {
  candidates: readonly HTMLElement[];
  container: HTMLElement;
}) {
  return candidates.find((element) => !isHiddenWithin({ container, element }));
}

function focusAndSelect(element: HTMLElement) {
  element.focus({ preventScroll: true });
  if (element instanceof HTMLInputElement) element.select();
}

function getTabbableCandidates(container: HTMLElement) {
  return Array.from(container.querySelectorAll("*")).filter(isTabbableCandidate);
}

function hasDisplayNoneUpTo({
  container,
  node,
}: {
  container: HTMLElement;
  node: Nullable<HTMLElement>;
}): boolean {
  if (node === null || node === container) return false;
  if (getComputedStyle(node).display === "none") return true;
  return hasDisplayNoneUpTo({ container, node: node.parentElement });
}

function isDisabled(element: HTMLElement) {
  return "disabled" in element && element.disabled === true;
}

function isHiddenWithin({ container, element }: { container: HTMLElement; element: HTMLElement }) {
  if (getComputedStyle(element).visibility === "hidden") return true;
  return hasDisplayNoneUpTo({ container, node: element });
}

function isTabbableCandidate(element: Element): element is HTMLElement {
  if (!(element instanceof HTMLElement)) return false;
  const isHiddenInput = element instanceof HTMLInputElement && element.type === "hidden";
  if (isDisabled(element) || element.hidden || isHiddenInput) return false;
  return element.tabIndex >= 0;
}
