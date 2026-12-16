"use client";

import type { ReactNode } from "react";

import { useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

type OverflowEdges = {
  end: boolean;
  start: boolean;
};

type QuickFiltersRowProps = {
  children: ReactNode;
  className?: string;
};

const QUICK_FILTERS_ROW = {
  activeChip: "[data-state=on]",
  edgeTolerancePx: 1,
  fadeMask: {
    both: "linear-gradient(to right, transparent, black 1.5rem, black calc(100% - 1.5rem), transparent)",
    end: "linear-gradient(to right, black calc(100% - 1.5rem), transparent)",
    none: undefined,
    start: "linear-gradient(to right, transparent, black 1.5rem)",
  },
  reducedMotionQuery: "(prefers-reduced-motion: reduce)",
  revealMarginPx: 24,
} as const;

export function QuickFiltersRow({ children, className }: QuickFiltersRowProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState<OverflowEdges>({ end: false, start: false });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (scroller === null) return;

    const measure = () => {
      const maxScroll = scroller.scrollWidth - scroller.clientWidth;
      const next = {
        end: scroller.scrollLeft < maxScroll - QUICK_FILTERS_ROW.edgeTolerancePx,
        start: scroller.scrollLeft > QUICK_FILTERS_ROW.edgeTolerancePx,
      };
      setEdges((previous) =>
        previous.end === next.end && previous.start === next.start ? previous : next,
      );
    };

    const initialChip = scroller.querySelector<HTMLElement>(QUICK_FILTERS_ROW.activeChip);
    if (initialChip !== null) revealChip({ behavior: "auto", chip: initialChip, scroller });

    const mutationObserver = new MutationObserver((records) => {
      measure();
      const turnedOn = records
        .filter((record) => record.type === "attributes" && record.oldValue !== "on")
        .map((record) => record.target)
        .filter(
          (target): target is HTMLElement =>
            target instanceof HTMLElement && target.dataset.state === "on",
        )
        .at(-1);
      if (turnedOn !== undefined) {
        revealChip({ behavior: preferredScrollBehavior(), chip: turnedOn, scroller });
      }
    });
    mutationObserver.observe(scroller, {
      attributeFilter: ["data-state"],
      attributeOldValue: true,
      characterData: true,
      childList: true,
      subtree: true,
    });

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(scroller);
    scroller.addEventListener("scroll", measure, { passive: true });

    return () => {
      mutationObserver.disconnect();
      resizeObserver.disconnect();
      scroller.removeEventListener("scroll", measure);
    };
  }, []);

  return (
    <div
      className={cn(
        "no-scrollbar max-sm:-mx-1 max-sm:-my-1 max-sm:overflow-x-auto max-sm:px-1 max-sm:py-1 max-sm:*:w-max max-sm:*:flex-nowrap",
        className,
      )}
      data-slot="quick-filters-row"
      ref={scrollerRef}
      style={{ maskImage: QUICK_FILTERS_ROW.fadeMask[fadeEdge(edges)] }}
    >
      {children}
    </div>
  );
}

function fadeEdge({ end, start }: OverflowEdges): keyof typeof QUICK_FILTERS_ROW.fadeMask {
  if (start && end) return "both";
  if (start) return "start";
  if (end) return "end";
  return "none";
}

function preferredScrollBehavior(): ScrollBehavior {
  return window.matchMedia(QUICK_FILTERS_ROW.reducedMotionQuery).matches ? "auto" : "smooth";
}

function revealChip({
  behavior,
  chip,
  scroller,
}: {
  behavior: ScrollBehavior;
  chip: HTMLElement;
  scroller: HTMLElement;
}) {
  const scrollerBox = scroller.getBoundingClientRect();
  const chipBox = chip.getBoundingClientRect();
  const overflowStart = scrollerBox.left + QUICK_FILTERS_ROW.revealMarginPx - chipBox.left;
  const overflowEnd = chipBox.right - (scrollerBox.right - QUICK_FILTERS_ROW.revealMarginPx);

  if (overflowStart > 0) {
    scroller.scrollTo({ behavior, left: scroller.scrollLeft - overflowStart });
    return;
  }
  if (overflowEnd > 0) scroller.scrollTo({ behavior, left: scroller.scrollLeft + overflowEnd });
}
