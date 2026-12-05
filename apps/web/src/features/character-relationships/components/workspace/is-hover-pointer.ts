import type { PointerEvent } from "react";

export function isHoverPointer(event: PointerEvent<Element>): boolean {
  return event.pointerType !== "touch";
}
