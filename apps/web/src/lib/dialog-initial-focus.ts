const INITIAL_FOCUS = {
  field: [
    "input:not([type='hidden'])",
    "select",
    "textarea",
    "[role='radio']",
    "[role='checkbox']",
    "[role='switch']",
    "[role='combobox']",
    "button[aria-pressed]",
    "button[aria-haspopup='dialog']",
  ].join(", "),
  nonTypingInputTypes: new Set([
    "button",
    "checkbox",
    "color",
    "file",
    "radio",
    "range",
    "reset",
    "submit",
  ]),
  touchFallback: "button",
  touchPointerQuery: "(pointer: coarse)",
} as const;

export function focusFirstDialogField(event: Event) {
  event.preventDefault();
  const container = event.currentTarget;
  if (!(container instanceof HTMLElement)) return;
  const target = initialFocusTarget(container) ?? container;
  target.focus();
}

function focusableWithin({
  container,
  selector,
}: {
  container: HTMLElement;
  selector: string;
}): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(":disabled") &&
      element.closest("[hidden]") === null,
  );
}

function initialFocusTarget(container: HTMLElement): HTMLElement | undefined {
  const fields = focusableWithin({ container, selector: INITIAL_FOCUS.field });
  if (!window.matchMedia(INITIAL_FOCUS.touchPointerQuery).matches) return fields[0];
  return (
    fields.find((field) => !opensKeyboard(field)) ??
    focusableWithin({ container, selector: INITIAL_FOCUS.touchFallback })[0]
  );
}

function opensKeyboard(field: HTMLElement): boolean {
  if (field instanceof HTMLTextAreaElement) return true;
  return field instanceof HTMLInputElement && !INITIAL_FOCUS.nonTypingInputTypes.has(field.type);
}
