"use client";

import { useEffect, useState } from "react";

import type {
  GraphPersonFocusChange,
  GraphPersonHover,
} from "../../model/workspace/graph-person-hover";
import type { GraphSceneSelection } from "./graph-scene-context";

import {
  GRAPH_PERSON_HOVER,
  isGraphPersonNavigationKey,
  toGraphPersonHover,
} from "../../model/workspace/graph-person-hover";

export function useGraphPersonHover(selection: GraphSceneSelection): {
  hover: GraphPersonHover;
  onFocusChange: (change: GraphPersonFocusChange) => void;
} {
  const [hover, setHover] = useState<GraphPersonHover>(GRAPH_PERSON_HOVER.idle);
  const [seenSelection, setSeenSelection] = useState<GraphSceneSelection>(selection);
  if (seenSelection !== selection) {
    setSeenSelection(selection);
    if (selection === null) {
      setHover((current) => toGraphPersonHover({ current, event: { kind: "clear" } }));
    }
  }
  const isKeyboardFocusArmed = hover.isKeyboardFocusArmed;
  useEffect(() => {
    if (isKeyboardFocusArmed) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isGraphPersonNavigationKey(event.key)) return;
      setHover((current) => toGraphPersonHover({ current, event: { kind: "navigation" } }));
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isKeyboardFocusArmed]);
  const isPointerLeaving = hover.isPointerLeaving;
  useEffect(() => {
    if (!isPointerLeaving) return;
    const timer = window.setTimeout(() => {
      setHover((current) =>
        toGraphPersonHover({ current, event: { kind: "pointerLeaveSettled" } }),
      );
    }, GRAPH_PERSON_HOVER.pointerLeaveGraceMs);
    return () => window.clearTimeout(timer);
  }, [isPointerLeaving]);

  function onFocusChange(change: GraphPersonFocusChange) {
    setHover((current) => toGraphPersonHover({ current, event: change }));
  }

  return { hover, onFocusChange };
}
