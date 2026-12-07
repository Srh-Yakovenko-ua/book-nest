"use client";

import type { KeyboardEvent, MouseEvent } from "react";

import { useRef, useState } from "react";

const TOGGLE_KEYS: ReadonlySet<string> = new Set([" ", "Enter"]);

export function useTooltipPressToggle() {
  const [isOpen, setIsOpen] = useState(false);
  const isPinned = useRef(false);
  const wasPinnedOnPress = useRef(false);

  function changeOpen(open: boolean) {
    if (!open) isPinned.current = false;
    setIsOpen(open);
  }

  function pin(open: boolean) {
    isPinned.current = open;
    setIsOpen(open);
  }

  return {
    root: { onOpenChange: changeOpen, open: isOpen },
    trigger: {
      onClick(event: MouseEvent) {
        event.preventDefault();
        pin(!wasPinnedOnPress.current);
        wasPinnedOnPress.current = false;
      },
      onKeyDown(event: KeyboardEvent) {
        if (!TOGGLE_KEYS.has(event.key)) return;
        event.preventDefault();
        pin(!isOpen);
      },
      onPointerDown() {
        wasPinnedOnPress.current = isPinned.current;
      },
    },
  };
}
