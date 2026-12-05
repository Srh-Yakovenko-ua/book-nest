import type { Nullable } from "@app/shared";

export function focusedElement(): Nullable<HTMLElement> {
  const focused = document.activeElement;
  return focused instanceof HTMLElement && focused !== document.body ? focused : null;
}

export function focusedElementOutside(container: Element): Nullable<HTMLElement> {
  const focused = focusedElement();
  return focused === null || container.contains(focused) ? null : focused;
}
