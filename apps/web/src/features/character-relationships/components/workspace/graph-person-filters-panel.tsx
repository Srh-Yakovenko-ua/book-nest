"use client";

import type { ReactNode } from "react";

import { RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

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

import type { GraphFilters } from "./graph-filters-body";

import { countGraphWorkspaceFilters } from "../../model/workspace/graph-workspace-params";
import { GraphFiltersBody } from "./graph-filters-body";

export type GraphPersonFiltersPanelProps = GraphFilters & {
  description?: ReactNode;
  onChange: (filters: GraphFilters) => void;
  onOpenChange?: (open: boolean) => void;
  onReset: () => void;
  triggerId: string;
  typesHint?: string;
};

const EMPTY_FILTERS: GraphFilters = { categories: [], types: [] };

export function GraphPersonFiltersPanel({
  categories,
  description,
  onChange,
  onOpenChange,
  onReset,
  triggerId,
  types,
  typesHint,
}: GraphPersonFiltersPanelProps) {
  const t = useTranslations("relationships.workspace");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<GraphFilters>(EMPTY_FILTERS);
  const filterCount = countGraphWorkspaceFilters({ categories, types });
  const hasNoFilters = filterCount === 0 && countGraphWorkspaceFilters(draft) === 0;

  function changeOpen(next: boolean) {
    if (next) setDraft({ categories, types });
    setOpen(next);
    onOpenChange?.(next);
  }

  return (
    <Sheet onOpenChange={changeOpen} open={open}>
      <SheetTrigger asChild>
        <Button id={triggerId} type="button" variant="outline">
          <UiIcon name="filter" size={16} />
          {filterCount === 0
            ? t("filters.trigger")
            : t("filters.triggerCount", { count: filterCount })}
        </Button>
      </SheetTrigger>
      <SheetContent
        className="gap-0 data-[side=right]:w-full sm:max-w-md"
        showCloseButton={false}
        side="right"
      >
        <SheetHeader className="flex-row items-start justify-between gap-3 py-3 pr-2">
          <div className="flex min-w-0 flex-col gap-1 pt-1">
            <SheetTitle>{t("filters.panel.title")}</SheetTitle>
            <SheetDescription>{description ?? t("help.filters")}</SheetDescription>
          </div>
          <SheetClose asChild>
            <Button
              aria-label={t("filters.panel.close")}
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
          <GraphFiltersBody
            categories={draft.categories}
            onChange={setDraft}
            types={draft.types}
            typesHint={typesHint ?? t("filters.panel.explanation")}
          />
        </div>
        <SheetFooter>
          <Button
            aria-disabled={hasNoFilters}
            className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            onClick={() => {
              if (hasNoFilters) return;
              onReset();
              setDraft(EMPTY_FILTERS);
            }}
            type="button"
            variant="ghost"
          >
            <RotateCcw aria-hidden className="size-4" />
            {t("filters.reset")}
          </Button>
          <Button
            onClick={() => {
              onChange(draft);
              changeOpen(false);
            }}
            type="button"
          >
            {t("filters.panel.apply")}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
