import type { Nullable } from "@app/shared";

const FOCUSABLE = [
  "input:not([type='hidden'])",
  "textarea",
  "select",
  "button",
  "a[href]",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

export function focusFirstInvalidField(container: Nullable<HTMLElement>): boolean {
  if (container === null) return false;
  for (const field of container.querySelectorAll<HTMLElement>("[aria-invalid='true']")) {
    const control = focusableControlOf(field);
    if (control === undefined) continue;
    control.focus({ preventScroll: true });
    control.scrollIntoView({ block: "center" });
    return true;
  }
  return false;
}

function focusableControlOf(field: HTMLElement): HTMLElement | undefined {
  if (isAvailable(field) && field.matches(FOCUSABLE)) return field;
  return Array.from(field.querySelectorAll<HTMLElement>(FOCUSABLE)).find(isAvailable);
}

function isAvailable(element: HTMLElement): boolean {
  return !element.matches(":disabled") && element.closest("[hidden]") === null;
}
