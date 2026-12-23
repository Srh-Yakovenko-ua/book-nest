"use client";

import type { Nullable } from "@app/shared";
import type { CSSProperties } from "react";

import { useEffect, useState } from "react";

const VIEWPORT_LIMITS = {
  crampedHeight: 360,
  zoomTolerance: 0.01,
} as const;

type VisibleViewport = { height: number; offsetTop: number };

type VisibleViewportStyle = CSSProperties & Record<"--visible-viewport-height", string>;

export function useVisibleViewport({ isEnabled }: { isEnabled: boolean }): {
  isCramped: boolean;
  style: undefined | VisibleViewportStyle;
} {
  const [visible, setVisible] = useState<Nullable<VisibleViewport>>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!isEnabled || viewport === null || viewport === undefined) return;

    const read = () => setVisible(partlyCoveredViewport(viewport));
    read();
    viewport.addEventListener("resize", read);
    viewport.addEventListener("scroll", read);
    return () => {
      viewport.removeEventListener("resize", read);
      viewport.removeEventListener("scroll", read);
    };
  }, [isEnabled]);

  if (visible === null) return { isCramped: false, style: undefined };
  return {
    isCramped: visible.height <= VIEWPORT_LIMITS.crampedHeight,
    style: {
      "--visible-viewport-height": `${visible.height}px`,
      top: visible.offsetTop + visible.height / 2,
    },
  };
}

function partlyCoveredViewport({
  height,
  offsetTop,
  scale,
}: VisualViewport): Nullable<VisibleViewport> {
  const isZoomed = Math.abs(scale - 1) > VIEWPORT_LIMITS.zoomTolerance;
  const isFullyVisible = height >= window.innerHeight - 1;
  return isZoomed || isFullyVisible ? null : { height, offsetTop };
}
