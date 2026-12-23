"use client";

import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { flushSync } from "react-dom";

import { UiIcon } from "@/components/icons";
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
import { loopTabWhileNestedLayerPausesRadixTrap } from "@/lib/loop-tab-while-nested-layer-pauses-trap";

import { FilterTrigger } from "./filter-trigger";

const FILTER_SHEET_ACTION_CLASS = "h-11 px-4 max-sm:flex-1 sm:h-10";

export type FilterSheetProps = FilterSheetBaseProps & FilterSheetModeProps;

type FilterSheetBaseProps = {
  activeCount: number;
  canReset: boolean;
  children: ReactNode;
  description: string;
  onOpenChange: (open: boolean) => void;
  onReset: () => void;
  open: boolean;
  title?: string;
  triggerId?: string;
};

type FilterSheetModeProps =
  | { canApply: boolean; mode?: "deferred"; onApply: () => void }
  | { canApply?: never; mode: "live"; onApply?: never };

export function FilterSheet(props: FilterSheetProps) {
  const {
    activeCount,
    canReset,
    children,
    description,
    onOpenChange,
    onReset,
    open,
    title,
    triggerId,
  } = props;
  const t = useTranslations("common.filters");
  const primaryActionRef = useRef<HTMLButtonElement>(null);

  function resetAndKeepFocus() {
    flushSync(onReset);
    primaryActionRef.current?.focus();
  }

  return (
    <Sheet onOpenChange={onOpenChange} open={open}>
      <SheetTrigger asChild>
        <FilterTrigger activeCount={activeCount} id={triggerId} />
      </SheetTrigger>
      <SheetContent
        className="gap-0 overflow-hidden p-0 data-[side=right]:h-dvh data-[side=right]:w-full data-[side=right]:sm:max-w-md"
        onKeyDown={loopTabWhileNestedLayerPausesRadixTrap}
        showCloseButton={false}
        side="right"
      >
        <SheetHeader className="shrink-0 flex-row items-start justify-between gap-3 py-3 pr-2 pl-4 sm:pl-6">
          <div className="flex min-w-0 flex-col gap-1 pt-2">
            <SheetTitle>{title ?? t("title")}</SheetTitle>
            <SheetDescription className="flex flex-col gap-1">
              <span>{description}</span>
              {props.mode === "live" ? (
                <span className="font-medium text-foreground">{t("liveDescription")}</span>
              ) : null}
            </SheetDescription>
          </div>
          <SheetClose asChild>
            <Button
              aria-label={t("close")}
              className="size-11 shrink-0 text-muted-foreground"
              size="icon"
              type="button"
              variant="ghost"
            >
              <UiIcon name="x" size={18} />
            </Button>
          </SheetClose>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-x-hidden overflow-y-auto overscroll-contain p-4 sm:p-6">
          {children}
        </div>
        <SheetFooter className="shrink-0 flex-row gap-3 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6">
          <Button
            className={FILTER_SHEET_ACTION_CLASS}
            disabled={!canReset}
            onClick={resetAndKeepFocus}
            type="button"
            variant="outline"
          >
            {t("reset")}
          </Button>
          {props.mode === "live" ? (
            <Button
              className={FILTER_SHEET_ACTION_CLASS}
              onClick={() => onOpenChange(false)}
              ref={primaryActionRef}
              type="button"
            >
              {t("done")}
            </Button>
          ) : (
            <Button
              className={FILTER_SHEET_ACTION_CLASS}
              disabled={!props.canApply}
              onClick={props.onApply}
              ref={primaryActionRef}
              type="button"
            >
              {t("apply")}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
