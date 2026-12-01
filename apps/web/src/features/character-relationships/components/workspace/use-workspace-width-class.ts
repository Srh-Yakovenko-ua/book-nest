"use client";

import type { Nullable } from "@app/shared";

import { useLayoutEffect, useState } from "react";

const WORKSPACE_WIDTH = {
  compactBelow: 640,
  guidedStart: { cardMin: 600 },
  path: { formMin: 560, gap: 16, panel: 360, scrollbarSlack: 24 },
  person: { gap: 12, graphMin: 820, panel: 360 },
  wideFrom: 1180,
} as const;

export type GuidedStartLayout = "single" | "split";

export type PathLayout = "single" | "split";

export type WorkspaceWidthClass = "compact" | "medium" | "wide";

export function toGuidedStartLayout(innerWidth: number): GuidedStartLayout {
  const { gap, panel } = WORKSPACE_WIDTH.person;
  return innerWidth >= WORKSPACE_WIDTH.guidedStart.cardMin + gap + panel ? "split" : "single";
}

export function toPathLayout(innerWidth: number, current: PathLayout = "single"): PathLayout {
  const { formMin, gap, panel, scrollbarSlack } = WORKSPACE_WIDTH.path;
  const enterFrom = formMin + gap + panel;
  const splitFrom = current === "split" ? enterFrom - scrollbarSlack : enterFrom;
  return innerWidth >= splitFrom ? "split" : "single";
}

export function toPersonWidthClass(innerWidth: number): WorkspaceWidthClass {
  if (innerWidth < WORKSPACE_WIDTH.compactBelow) return "compact";
  const { gap, graphMin, panel } = WORKSPACE_WIDTH.person;
  return innerWidth >= graphMin + gap + panel ? "wide" : "medium";
}

export function toWorkspaceWidthClass(width: number): WorkspaceWidthClass {
  if (width < WORKSPACE_WIDTH.compactBelow) return "compact";
  return width >= WORKSPACE_WIDTH.wideFrom ? "wide" : "medium";
}

export function useWorkspaceWidthClass(): {
  element: Nullable<HTMLElement>;
  guidedStartLayout: GuidedStartLayout;
  pathLayout: PathLayout;
  personWidthClass: WorkspaceWidthClass;
  ref: (element: Nullable<HTMLElement>) => void;
  widthClass: WorkspaceWidthClass;
} {
  const [element, setElement] = useState<Nullable<HTMLElement>>(null);
  const [widthClass, setWidthClass] = useState<WorkspaceWidthClass>("medium");
  const [personWidthClass, setPersonWidthClass] = useState<WorkspaceWidthClass>("medium");
  const [guidedStartLayout, setGuidedStartLayout] = useState<GuidedStartLayout>("single");
  const [pathLayout, setPathLayout] = useState<PathLayout>("single");

  useLayoutEffect(() => {
    if (element === null) return;
    const measure = () => {
      const styles = getComputedStyle(element);
      const padding =
        Number.parseFloat(styles.paddingLeft) + Number.parseFloat(styles.paddingRight);
      const innerWidth = element.clientWidth - (padding || 0);
      setWidthClass(toWorkspaceWidthClass(element.clientWidth));
      setPersonWidthClass(toPersonWidthClass(innerWidth));
      setGuidedStartLayout(toGuidedStartLayout(innerWidth));
      setPathLayout((current) => toPathLayout(innerWidth, current));
    };
    if (element.clientWidth > 0) measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return {
    element,
    guidedStartLayout,
    pathLayout,
    personWidthClass,
    ref: setElement,
    widthClass,
  };
}
