"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useLayoutEffect, useRef, useState } from "react";

const PATH_ROUTE_LAYOUT = {
  horizontalFrom: 560,
} as const;

export type PathRouteLayout = "horizontal" | "vertical";

type PathRouteLayoutState = {
  containerRef: RefObject<Nullable<HTMLDivElement>>;
  layout: PathRouteLayout;
  listRef: RefObject<Nullable<HTMLOListElement>>;
};

type PathRouteWidth = { contentKey: string; width: number };

export function usePathRouteLayout(contentKey: string): PathRouteLayoutState {
  const containerRef = useRef<Nullable<HTMLDivElement>>(null);
  const listRef = useRef<Nullable<HTMLOListElement>>(null);
  const horizontalWidth = useRef<Nullable<PathRouteWidth>>(null);
  const renderedLayout = useRef<PathRouteLayout>("horizontal");
  const [fitted, setFitted] = useState<{ contentKey: string; layout: PathRouteLayout }>({
    contentKey,
    layout: "horizontal",
  });
  const layout = fitted.contentKey === contentKey ? fitted.layout : "horizontal";

  useLayoutEffect(() => {
    renderedLayout.current = layout;
  }, [layout]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const list = listRef.current;
    if (container === null || list === null) return;

    const fit = () => {
      const { clientWidth } = container;
      if (clientWidth === 0) return;
      if (renderedLayout.current === "horizontal") {
        horizontalWidth.current = { contentKey, width: list.scrollWidth };
      }
      const measured = horizontalWidth.current;
      if (measured === null || measured.contentKey !== contentKey) return;
      const requiredWidth = Math.max(PATH_ROUTE_LAYOUT.horizontalFrom, measured.width);
      const next = clientWidth >= requiredWidth ? "horizontal" : "vertical";
      setFitted((current) =>
        current.contentKey === contentKey && current.layout === next
          ? current
          : { contentKey, layout: next },
      );
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    observer.observe(list);
    return () => observer.disconnect();
  }, [contentKey]);

  return { containerRef, layout, listRef };
}
