"use client";

import type { MouseEvent } from "react";

import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const YEARS_PER_PAGE = 12;

const triggerClassName =
  "flex h-11 w-full cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-input bg-field px-3 text-sm whitespace-nowrap transition-colors outline-none select-none sm:h-10 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40";

const clearClassName =
  "absolute top-1/2 right-2 flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors after:absolute after:-inset-1 hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

type YearPickerClearProps = { clearable: false } | { clearable?: true; clearLabel: string };

type YearPickerProps = YearPickerClearProps & {
  ariaLabel?: string;
  className?: string;
  describedBy?: string;
  id: string;
  invalid?: boolean;
  max: number;
  min: number;
  nextLabel: string;
  onChange: (year: null | number) => void;
  placeholder?: string;
  prevLabel: string;
  value: null | number;
};

export function YearPicker({
  ariaLabel,
  className,
  describedBy,
  id,
  invalid,
  max,
  min,
  nextLabel,
  onChange,
  placeholder,
  prevLabel,
  value,
  ...clearProps
}: YearPickerProps) {
  const [open, setOpen] = useState(false);
  const clearLabel = clearProps.clearable === false ? null : clearProps.clearLabel;
  const isClearShown = value !== null && clearLabel !== null;
  const [pageStart, setPageStart] = useState(() => alignPageStart(value ?? max, max));

  const years = Array.from({ length: YEARS_PER_PAGE }, (_, index) => pageStart + index);
  const canGoPrev = pageStart > min;
  const canGoNext = pageStart + YEARS_PER_PAGE - 1 < max;
  const rangeLabel = `${pageStart} – ${pageStart + YEARS_PER_PAGE - 1}`;

  function handleOpenChange(next: boolean) {
    if (next) setPageStart(alignPageStart(value ?? max, max));
    setOpen(next);
  }

  function handleClear(event: MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    onChange(null);
  }

  function handleSelect(year: number) {
    onChange(year);
    setOpen(false);
  }

  return (
    <Popover onOpenChange={handleOpenChange} open={open}>
      <div className="relative w-full">
        <PopoverTrigger
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          aria-label={
            ariaLabel === undefined || value === null ? ariaLabel : `${ariaLabel}, ${value}`
          }
          className={cn(triggerClassName, isClearShown && "pr-9", className)}
          id={id}
          type="button"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <UiIcon className="shrink-0 text-muted-foreground" name="calendar" size={16} />
            <span className={cn("truncate", value === null && "text-muted-foreground")}>
              {value === null ? placeholder : value}
            </span>
          </span>
        </PopoverTrigger>
        {isClearShown ? (
          <button
            aria-label={clearLabel}
            className={clearClassName}
            onClick={handleClear}
            type="button"
          >
            <UiIcon name="x" size={14} />
          </button>
        ) : null}
      </div>
      <PopoverContent align="start" className="w-64">
        <div className="flex items-center justify-between gap-1">
          <Button
            aria-label={prevLabel}
            className="max-sm:touch-target"
            disabled={!canGoPrev}
            onClick={() => setPageStart((start) => start - YEARS_PER_PAGE)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <UiIcon name="chevron-left" size={16} />
          </Button>
          <span className="text-sm font-medium tabular-nums">{rangeLabel}</span>
          <Button
            aria-label={nextLabel}
            className="max-sm:touch-target"
            disabled={!canGoNext}
            onClick={() => setPageStart((start) => start + YEARS_PER_PAGE)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            <UiIcon name="chevron-right" size={16} />
          </Button>
        </div>
        <div className="grid grid-cols-3 gap-1 touch-rows-0.5">
          {years.map((year) => (
            <Button
              className="w-full tabular-nums"
              disabled={year < min || year > max}
              key={year}
              onClick={() => handleSelect(year)}
              size="card"
              type="button"
              variant={year === value ? "default" : "ghost"}
            >
              {year}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function alignPageStart(year: number, max: number): number {
  const bucket = Math.floor((max - Math.min(year, max)) / YEARS_PER_PAGE);
  return max - bucket * YEARS_PER_PAGE - (YEARS_PER_PAGE - 1);
}
