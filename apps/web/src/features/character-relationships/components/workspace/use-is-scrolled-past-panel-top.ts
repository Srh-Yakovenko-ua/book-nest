"use client";

import type { Nullable } from "@app/shared";

import { useEffect, useState } from "react";

const PANEL_SCROLL = {
  bodySelector: "[data-graph-panel-body]",
} as const;

export function useIsScrolledPastPanelTop({
  element,
  offset,
}: {
  element: Nullable<HTMLElement>;
  offset: number;
}): boolean {
  const [isPast, setPast] = useState(false);

  useEffect(() => {
    if (element === null || typeof IntersectionObserver === "undefined") return;
    const body = element.closest<HTMLElement>(PANEL_SCROLL.bodySelector);
    if (body === null) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry === undefined) return;
        setPast(
          !entry.isIntersecting &&
            element.getBoundingClientRect().top < body.getBoundingClientRect().top + offset,
        );
      },
      { root: body, rootMargin: `${-offset}px 0px 0px 0px` },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, offset]);

  return isPast;
}
