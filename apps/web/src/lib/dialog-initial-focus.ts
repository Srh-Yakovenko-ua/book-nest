import type { Nullable } from "@app/shared";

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

type DialogFocusMemory = {
  last: Nullable<HTMLElement>;
  parked: Nullable<HTMLElement>;
};

export function focusDialogContent(event: Event) {
  event.preventDefault();
  const content = event.currentTarget;
  if (!(content instanceof HTMLElement)) return;
  keepFocusInDialogWhileDisabled(event);
  content.focus({ preventScroll: true });
}

export function focusFirstDialogField(event: Event) {
  event.preventDefault();
  const container = event.currentTarget;
  if (!(container instanceof HTMLElement)) return;
  const target = initialFocusTarget(container) ?? container;
  target.focus();
}

export function keepFocusInDialogWhileDisabled(event: Event) {
  const content = event.currentTarget;
  if (!(content instanceof HTMLElement)) return;
  const focus: DialogFocusMemory = { last: null, parked: null };
  content.addEventListener("focusin", (focusEvent) => {
    const target = focusEvent.target;
    if (!(target instanceof HTMLElement) || target === content) return;
    focus.last = target;
    focus.parked = null;
  });
  const observer = new MutationObserver(() => {
    if (!content.isConnected) {
      observer.disconnect();
      return;
    }
    if (parkFocusOfDisabledControl({ content, focus })) return;
    returnParkedFocus({ content, focus });
  });
  observer.observe(content, { attributeFilter: ["disabled"], childList: true, subtree: true });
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

function parkFocusOfDisabledControl({
  content,
  focus,
}: {
  content: HTMLElement;
  focus: DialogFocusMemory;
}): boolean {
  const { last } = focus;
  if (last === null || !last.matches(":disabled")) return false;
  const active = document.activeElement;
  if (active !== last && active !== null && active !== document.body) return false;
  focus.parked = last;
  content.focus({ preventScroll: true });
  return true;
}

function returnParkedFocus({ content, focus }: { content: HTMLElement; focus: DialogFocusMemory }) {
  const { parked } = focus;
  if (parked === null || document.activeElement !== content) return;
  const target = parked.isConnected ? parked : initialFocusTarget(content);
  if (target === undefined || target.matches(":disabled")) return;
  focus.parked = null;
  target.focus({ preventScroll: true });
}
