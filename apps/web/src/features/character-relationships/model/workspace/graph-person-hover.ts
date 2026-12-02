import type { Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { GraphPersonFocus } from "./graph-person-emphasis";

export type GraphPersonFocusChange =
  { focus: GraphPersonFocus; kind: "keyboard" } | { focus: GraphPersonFocus; kind: "pointer" };

export type GraphPersonHover = {
  focus: GraphPersonFocus;
  isKeyboardFocusArmed: boolean;
  isPointerLeaving: boolean;
  lineAnchorId: Nullable<string>;
};

export type GraphPersonHoverEvent =
  | GraphPersonFocusChange
  | { kind: "clear" }
  | { kind: "navigation" }
  | { kind: "pointerLeaveSettled" };

export const GRAPH_PERSON_HOVER = {
  idle: { focus: null, isKeyboardFocusArmed: true, isPointerLeaving: false, lineAnchorId: null },
  navigationKeys: new Set(["ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp", "Tab"]),
  pointerLeaveGraceMs: 160,
} as const satisfies {
  idle: GraphPersonHover;
  navigationKeys: ReadonlySet<string>;
  pointerLeaveGraceMs: number;
};

export function isGraphPersonNavigationKey(key: string): boolean {
  return GRAPH_PERSON_HOVER.navigationKeys.has(key);
}

export function toGraphPersonHover({
  current,
  event,
}: {
  current: GraphPersonHover;
  event: GraphPersonHoverEvent;
}): GraphPersonHover {
  switch (event.kind) {
    case "clear":
      return { ...GRAPH_PERSON_HOVER.idle, isKeyboardFocusArmed: false };
    case "keyboard":
      return current.isKeyboardFocusArmed
        ? { ...GRAPH_PERSON_HOVER.idle, focus: event.focus }
        : current;
    case "navigation":
      return { ...current, isKeyboardFocusArmed: true };
    case "pointer":
      return toPointerHover({ current, focus: event.focus });
    case "pointerLeaveSettled":
      return current.isPointerLeaving ? GRAPH_PERSON_HOVER.idle : current;
    default:
      return assertNever(event);
  }
}

function toLineAnchorId({
  current,
  focus,
}: {
  current: GraphPersonHover;
  focus: NonNullable<GraphPersonFocus>;
}): Nullable<string> {
  if (focus.kind === "character") return null;
  if (current.focus?.kind === "character") return current.focus.id;
  return current.lineAnchorId;
}

function toPointerHover({
  current,
  focus,
}: {
  current: GraphPersonHover;
  focus: GraphPersonFocus;
}): GraphPersonHover {
  if (focus === null && current.focus === null && current.isKeyboardFocusArmed) return current;
  if (focus === null) {
    return { ...current, isKeyboardFocusArmed: true, isPointerLeaving: current.focus !== null };
  }
  return {
    focus,
    isKeyboardFocusArmed: true,
    isPointerLeaving: false,
    lineAnchorId: toLineAnchorId({ current, focus }),
  };
}
