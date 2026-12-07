"use client";

import type { KeyboardEvent, MouseEvent } from "react";

import { useRef, useState } from "react";

const TOGGLE_KEYS: ReadonlySet<string> = new Set([" ", "Enter"]);

export function useTooltipPressToggle() {
  const [isOpen, setIsOpen] = useState(false);
  const wasOpenOnPress = useRef(false);

  return {
    root: { onOpenChange: setIsOpen, open: isOpen },
    trigger: {
      onClick(event: MouseEvent) {
        event.preventDefault();
        setIsOpen(!wasOpenOnPress.current);
        wasOpenOnPress.current = false;
      },
      onKeyDown(event: KeyboardEvent) {
        if (!TOGGLE_KEYS.has(event.key)) return;
        event.preventDefault();
        setIsOpen((open) => !open);
      },
      onPointerDown() {
        wasOpenOnPress.current = isOpen;
      },
    },
  };
}
