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
import { useIsTextClamped } from "@/hooks/use-is-text-clamped";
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
  const desktopUnavailableHintId = useId();
  const accessibleLabel = label ?? t("label");
  const current = options.find((option) => option.value === value);
  const fullLabel = current?.label ?? "";
  const compactLabel = current?.triggerLabel ?? fullLabel;
  const { isClamped: isFullLabelClamped, ref: fullLabelMeasureRef } =
    useIsTextClamped<HTMLSpanElement>(fullLabel);
  const widthClass = COLLECTION_CONTROL_SIZE.sortWidth[width];
  const unavailableSentences = options.flatMap((option) =>
    option.disabledHint === undefined
      ? []
      : [t("unavailable", { hint: option.disabledHint, label: option.label })],
  );
  const unavailableHint =
    unavailableSentences.length === 0 ? undefined : unavailableSentences.join(" ");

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
          triggerLabel={compactLabel}
          unavailableHint={unavailableHint}
          value={value}
        />
      </div>
      <div className={cn("hidden sm:block", widthClass, className)}>
        <Select onValueChange={selectValue} value={value}>
          <SelectTrigger
            aria-describedby={unavailableHint === undefined ? undefined : desktopUnavailableHintId}
            aria-label={accessibleLabel}
            className={cn(
              "w-full data-[size=default]:h-10 *:data-[slot=select-value]:relative *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:flex-1",
              COLLECTION_CONTROL_SIZE.sortTrigger,
            )}
            clearLabel={t("reset")}
            isClearable={value !== defaultValue}
            onClear={() => onChange(defaultValue)}
          >
            <SelectValue>
              <span
                aria-hidden
                className="invisible absolute inset-x-0 truncate"
                ref={fullLabelMeasureRef}
              >
                {fullLabel}
              </span>
              {isFullLabelClamped ? (
                <>
                  <span aria-hidden className="truncate">
                    {compactLabel}
                  </span>
                  <span className="sr-only">{fullLabel}</span>
                </>
              ) : (
                fullLabel
              )}
            </SelectValue>
          </SelectTrigger>
          {unavailableHint === undefined ? null : (
            <span hidden id={desktopUnavailableHintId}>
              {unavailableHint}
            </span>
          )}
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
