"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { groupMobileSortRows, MobileSortSheet } from "@/components/ui/mobile-sort-sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

import { COLLECTION_CONTROL_SIZE, type CollectionSortWidth } from "./collection-control-size";

export type CollectionSortOption<T extends string> = {
  disabledHint?: string;
  groupKey?: string;
  groupLabel?: string;
  label: string;
  mobileLabel?: string;
  triggerLabel?: string;
  value: T;
};

type ResponsiveSortControlProps<T extends string> = {
  className?: string;
  defaultValue: T;
  label?: string;
  onChange: (value: T) => void;
  options: readonly CollectionSortOption<T>[];
  value: T;
  width?: CollectionSortWidth;
};

const UNGROUPED_SORT_KEY = "ungrouped";

export function ResponsiveSortControl<T extends string>({
  className,
  defaultValue,
  label,
  onChange,
  options,
  value,
  width = "auto",
}: ResponsiveSortControlProps<T>) {
  const t = useTranslations("common.collection.sort");
  const id = useId();
  const accessibleLabel = label ?? t("label");
  const current = options.find((option) => option.value === value);
  const widthClass = COLLECTION_CONTROL_SIZE.sortWidth[width];

  function selectValue(next: string) {
    const option = options.find((candidate) => candidate.value === next);
    if (option === undefined || option.disabledHint !== undefined) return;
    onChange(option.value);
  }

  return (
    <>
      <div className={cn("flex sm:hidden", widthClass, className)}>
        <MobileSortSheet
          className={cn(COLLECTION_CONTROL_SIZE.height, "w-full")}
          closeLabel={t("close")}
          description={t("sheetDescription")}
          groups={groupMobileSortRows(
            options.map((option) => ({
              groupKey: option.groupKey ?? UNGROUPED_SORT_KEY,
              label: option.mobileLabel ?? option.label,
              value: option.value,
              ...(option.groupLabel === undefined ? {} : { groupLabel: option.groupLabel }),
              ...(option.disabledHint === undefined ? {} : { disabledHint: option.disabledHint }),
            })),
          )}
          id={id}
          label={accessibleLabel}
          onChange={selectValue}
          title={t("sheetTitle")}
          triggerLabel={current?.triggerLabel ?? current?.label ?? ""}
          value={value}
        />
      </div>
      <div className={cn("hidden sm:block", widthClass, className)}>
        <Select onValueChange={selectValue} value={value}>
          <SelectTrigger
            aria-label={accessibleLabel}
            className={cn("w-full data-[size=default]:h-10", COLLECTION_CONTROL_SIZE.sortTrigger)}
            clearLabel={t("reset")}
            isClearable={value !== defaultValue}
            onClear={() => onChange(defaultValue)}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem
                disabled={option.disabledHint !== undefined}
                key={option.value}
                value={option.value}
              >
                {option.disabledHint === undefined ? (
                  option.label
                ) : (
                  <span className="flex flex-col gap-0.5">
                    {option.label}
                    <span className="text-xs text-muted-foreground">{option.disabledHint}</span>
                  </span>
                )}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  );
}
