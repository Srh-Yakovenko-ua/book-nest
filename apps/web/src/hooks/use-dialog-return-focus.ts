"use client";

import type { Nullable } from "@app/shared";

import { useLayoutEffect, useRef } from "react";

const PAGE_LANDMARK = "main h1, main h2, main";

export const RETURN_FOCUS_ATTRIBUTE = "data-return-focus";

export function useDialogReturnFocus({
  onCloseAutoFocus,
  open,
}: {
  onCloseAutoFocus?: (event: Event) => void;
  open: boolean;
}): (event: Event) => void {
  const openerRef = useRef<Nullable<HTMLElement>>(null);

  useLayoutEffect(() => {
    if (open) openerRef.current = openerOf(document.activeElement);
  }, [open]);

  return (event) => {
    onCloseAutoFocus?.(event);
    if (event.defaultPrevented) return;
    event.preventDefault();
    const opener = openerRef.current;
    if (opener?.isConnected && !opener.matches(":disabled")) {
      opener.focus({ preventScroll: true });
      return;
    }
    const fallback = document.querySelector<HTMLElement>(
      `[${RETURN_FOCUS_ATTRIBUTE}]:not(:disabled)`,
    );
    if (fallback !== null) {
      fallback.focus({ preventScroll: true });
      return;
    }
    focusLandmark(document.querySelector<HTMLElement>(PAGE_LANDMARK));
  };
}

function focusLandmark(landmark: Nullable<HTMLElement>) {
  if (landmark === null) return;
  if (!landmark.hasAttribute("tabindex")) landmark.tabIndex = -1;
  landmark.focus({ preventScroll: true });
}

function openerOf(active: Nullable<Element>): Nullable<HTMLElement> {
  if (!(active instanceof HTMLElement) || active === document.body) return null;
  const triggerId = active.closest("[role='menu']")?.getAttribute("aria-labelledby");
  return triggerId ? document.getElementById(triggerId) : active;
}
