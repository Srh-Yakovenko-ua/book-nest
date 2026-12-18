import type { Nullable } from "@app/shared";

export function focusOnMount(element: Nullable<HTMLElement>) {
  element?.focus();
}

export function focusWhenNothingFocused(element: Nullable<HTMLElement>) {
  if (element === null || !isNothingFocused()) return;
  element.focus();
}

export function isNothingFocused(): boolean {
  const { activeElement } = document;
  return activeElement === null || activeElement === document.body;
}
