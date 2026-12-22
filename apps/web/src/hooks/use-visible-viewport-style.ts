"use client";

import type { Nullable } from "@app/shared";
import type { CSSProperties } from "react";

import { useEffect, useState } from "react";

const ZOOM_TOLERANCE = 0.01;

type VisibleViewport = { height: number; offsetTop: number };

type VisibleViewportStyle = CSSProperties & Record<"--visible-viewport-height", string>;

export function useVisibleViewportStyle(): undefined | VisibleViewportStyle {
  const [visible, setVisible] = useState<Nullable<VisibleViewport>>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (viewport === null || viewport === undefined) return;

    const read = () => setVisible(partlyCoveredViewport(viewport));
    read();
    viewport.addEventListener("resize", read);
    viewport.addEventListener("scroll", read);
    return () => {
      viewport.removeEventListener("resize", read);
      viewport.removeEventListener("scroll", read);
    };
  }, []);

  if (visible === null) return undefined;
  return {
    "--visible-viewport-height": `${visible.height}px`,
    top: visible.offsetTop + visible.height / 2,
  };
}

function partlyCoveredViewport({
  height,
  offsetTop,
  scale,
}: VisualViewport): Nullable<VisibleViewport> {
  const isZoomed = Math.abs(scale - 1) > ZOOM_TOLERANCE;
  const isFullyVisible = height >= window.innerHeight - 1;
  return isZoomed || isFullyVisible ? null : { height, offsetTop };
}
