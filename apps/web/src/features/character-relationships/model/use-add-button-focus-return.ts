"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useEffect, useRef, useState } from "react";

export function useAddButtonFocusReturn(containerRef: RefObject<Nullable<HTMLElement>>) {
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const [isAwaitingFocus, setAwaitingFocus] = useState(false);

  useEffect(() => {
    if (!isAwaitingFocus) return;

    function settleReturnedFocus({ target }: FocusEvent) {
      const container = containerRef.current;
      if (container === null || !(target instanceof Node)) return;
      if (target.contains(container)) {
        addButtonRef.current?.focus();
        return;
      }
      if (container.contains(target)) setAwaitingFocus(false);
    }

    document.addEventListener("focusin", settleReturnedFocus);
    return () => document.removeEventListener("focusin", settleReturnedFocus);
  }, [containerRef, isAwaitingFocus]);

  return { addButtonRef, awaitReturnedFocus: () => setAwaitingFocus(true) };
}
