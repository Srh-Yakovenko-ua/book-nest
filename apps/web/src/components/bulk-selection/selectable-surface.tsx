"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { isSelectionFull } from "@/lib/create-selection-store";
import { cn } from "@/lib/utils";

import { useSelection, useSelectionContext } from "./selection-context";

const LIMIT_KEY = {
  books: "limitReachedBooks",
  shipments: "limitReachedShipments",
} as const;

type SelectableSurfaceProps = {
  children: ReactNode;
  className?: string;
  id: string;
  isSelectable?: boolean;
  label: string;
  layout: "corner" | "leading";
};

export function SelectableSurface({
  children,
  className,
  id,
  isSelectable = true,
  label,
  layout,
}: SelectableSurfaceProps) {
  const t = useTranslations("common.bulkSelection.mode");
  const { store, unit } = useSelectionContext();
  const mode = useSelection((state) => state.mode);
  const isChecked = useSelection((state) => state.selected.has(id));
  const isLocked = useSelection((state) => state.isLocked);
  const isTransitioning = useSelection((state) => state.isTransitioning);
  const isFull = useSelection(isSelectionFull);
  const cap = useSelection((state) => state.cap);
  const reasonId = useId();

  const isSelecting = mode && isSelectable;
  const isDisabled = isLocked || (!isChecked && (isFull || isTransitioning));
  const isLeading = layout === "leading";

  function toggle() {
    if (!isDisabled) store.toggle(id);
  }

  return (
    <div
      className={cn(
        "relative min-w-0",
        isLeading ? "flex items-stretch" : "grid h-full",
        isLeading && isSelecting && "gap-2",
        className,
      )}
      data-selected={isSelecting && isChecked ? "" : undefined}
      data-slot="selectable-surface"
    >
      {isSelecting ? (
        <div
          className={cn(
            "pointer-events-none z-20 grid size-11 shrink-0 place-items-center",
            isLeading
              ? "relative self-center"
              : "absolute top-1 right-1 rounded-xl border border-border bg-card shadow-card",
          )}
        >
          <Checkbox
            aria-describedby={!isChecked && isFull ? reasonId : undefined}
            aria-label={label}
            checked={isChecked}
            className="pointer-events-auto size-5 after:-inset-3"
            disabled={isDisabled}
            onCheckedChange={toggle}
          />
          {!isChecked && isFull ? (
            <span className="sr-only" id={reasonId}>
              {t(LIMIT_KEY[unit], { max: cap })}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        className={cn(
          "min-w-0",
          isLeading ? "flex-1" : "grid h-full",
          mode && "isolate",
          !isLeading && isSelecting && "**:data-[slot=book-card-actions]:invisible",
        )}
        inert={mode}
      >
        {children}
      </div>
      {isSelecting ? (
        <div
          aria-hidden
          className={cn(
            "absolute inset-0 z-10 cursor-pointer rounded-xl",
            isChecked && "bg-primary/5 ring-2 ring-primary",
            isDisabled && "cursor-not-allowed",
          )}
          onClick={toggle}
        />
      ) : null}
    </div>
  );
}
