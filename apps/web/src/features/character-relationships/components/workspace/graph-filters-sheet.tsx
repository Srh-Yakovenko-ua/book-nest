"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const FILTERS_TRIGGER = {
  regular: { base: "h-10", counted: "max-sm:px-2.5", plain: "max-sm:w-10 max-sm:px-0" },
  touch: { base: "h-11", counted: "max-sm:px-2.5", plain: "max-sm:w-11 max-sm:px-0" },
} as const;

export type GraphFiltersLabels = {
  counted: (count: number) => string;
  plain: string;
  title: string;
};

export type GraphFiltersTriggerSize = keyof typeof FILTERS_TRIGGER;

type GraphFiltersSheetProps = {
  children: ReactNode;
  count: number;
  description: ReactNode;
  labels?: GraphFiltersLabels;
  onApply: () => void;
  onOpenChange: (open: boolean) => void;
  reset: Nullable<GraphFiltersSheetReset>;
  triggerId: string;
  triggerSize?: GraphFiltersTriggerSize;
};

type GraphFiltersSheetReset = {
  disabled: boolean;
  label: string;
  onReset: () => void;
};

export function GraphFiltersSheet({
  children,
  count,
  description,
  labels: customLabels,
  onApply,
  onOpenChange,
  reset,
  triggerId,
  triggerSize = "regular",
}: GraphFiltersSheetProps) {
  const t = useTranslations("relationships.workspace.filters");
  const [open, setOpen] = useState(false);
  const trigger = FILTERS_TRIGGER[triggerSize];
  const labels = customLabels ?? {
    counted: (value: number) => t("triggerCount", { count: value }),
    plain: t("trigger"),
    title: t("panel.title"),
  };

  function changeOpen(next: boolean) {
    setOpen(next);
    onOpenChange(next);
  }

  return (
    <Sheet onOpenChange={changeOpen} open={open}>
      <SheetTrigger asChild>
        <Button
          aria-label={count > 0 ? labels.counted(count) : undefined}
          className={cn(trigger.base, count > 0 ? trigger.counted : trigger.plain)}
          id={triggerId}
          type="button"
          variant="secondary"
        >
          <UiIcon name="funnel" size={16} />
          <span className="max-sm:sr-only">{labels.plain}</span>
          {count > 0 ? (
            <Badge aria-hidden className="ml-0.5" variant="secondary">
              {count}
            </Badge>
          ) : null}
        </Button>
      </SheetTrigger>
      <SheetContent
        className="gap-0 data-[side=right]:w-full sm:max-w-md"
        showCloseButton={false}
        side="right"
      >
        <SheetHeader className="flex-row items-start justify-between gap-3 py-3 pr-2">
          <div className="flex min-w-0 flex-col gap-1 pt-1">
            <SheetTitle>{labels.title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </div>
          <SheetClose asChild>
            <Button
              aria-label={t("panel.close")}
              className="size-11 shrink-0 text-muted-foreground"
              size="icon"
              type="button"
              variant="ghost"
            >
              <UiIcon name="x" size={18} />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">
          {children}
        </div>
        <SheetFooter className="sm:flex-wrap">
          {reset ? (
            <Button
              aria-disabled={reset.disabled}
              className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              onClick={() => {
                if (reset.disabled) return;
                reset.onReset();
              }}
              type="button"
              variant="ghost"
            >
              <RotateCcw aria-hidden className="size-4" />
              {reset.label}
            </Button>
          ) : null}
          <Button
            onClick={() => {
              onApply();
              changeOpen(false);
            }}
            type="button"
          >
            {t("panel.apply")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
