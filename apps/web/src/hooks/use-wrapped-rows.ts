"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useLayoutEffect, useRef, useState } from "react";

type WrappedItemBox = { height: number; top: number };

type WrappedOverflow = { height: number; visibleCount: number };

export function measureWrappedOverflow({
  boxes,
  maxRows,
}: {
  boxes: readonly WrappedItemBox[];
  maxRows: number;
}): Nullable<WrappedOverflow> {
  const rowTops = [...new Set(boxes.map(({ top }) => top))];
  const [firstTop] = rowTops;
  const overflowTop = rowTops[maxRows];
  if (firstTop === undefined || overflowTop === undefined) return null;
  const visible = boxes.filter(({ top }) => top < overflowTop);
  const visibleBottom = Math.max(...visible.map(({ height, top }) => top + height));
  return { height: visibleBottom - firstTop, visibleCount: visible.length };
}

export function useWrappedRows<TElement extends HTMLElement>({
  itemsKey,
  maxRows,
}: {
  itemsKey: string;
  maxRows: number;
}): { listRef: RefObject<Nullable<TElement>>; overflow: Nullable<WrappedOverflow> } {
  const listRef = useRef<Nullable<TElement>>(null);
  const [overflow, setOverflow] = useState<Nullable<WrappedOverflow>>(null);

  useLayoutEffect(() => {
    const list = listRef.current;
    if (list === null) return;

    const measure = () => {
      const boxes = [...list.children].flatMap((item) =>
        item instanceof HTMLElement ? [{ height: item.offsetHeight, top: item.offsetTop }] : [],
      );
      const next = measureWrappedOverflow({ boxes, maxRows });
      setOverflow((current) => (isSameOverflow(current, next) ? current : next));
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(list);

    return () => observer.disconnect();
  }, [itemsKey, maxRows]);

  return { listRef, overflow };
}

function isSameOverflow(left: Nullable<WrappedOverflow>, right: Nullable<WrappedOverflow>) {
  return left?.height === right?.height && left?.visibleCount === right?.visibleCount;
}
