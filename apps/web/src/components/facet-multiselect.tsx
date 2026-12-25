"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FIELD_TRIGGER_BORDER } from "@/components/ui/field-trigger-border";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

export type FacetOption = {
  count?: number;
  label: string;
  value: string;
};

export type FacetOptionsStatus = "error" | "pending" | "success";

type FacetMultiselectProps = {
  emptyText?: string;
  fallbackLabel?: (value: string) => string;
  hideSelection?: boolean;
  isSearching?: boolean;
  label: string;
  onOpenChange?: (open: boolean) => void;
  onRetry?: () => void;
  onSearchChange?: (next: string) => void;
  onValueChange: (next: string[]) => void;
  options: FacetOption[];
  placeholder: string;
  resolveLabel?: (value: string) => string | undefined;
  searchingText?: string;
  searchPlaceholder: string;
  selectedText: (count: number) => string;
  status?: FacetOptionsStatus;
  value: string[];
};

type ListNotice = "empty" | "error" | "loading";

export function FacetMultiselect({
  emptyText,
  fallbackLabel,
  hideSelection = false,
  isSearching,
  label,
  onOpenChange,
  onRetry,
  onSearchChange,
  onValueChange,
  options,
  placeholder,
  resolveLabel,
  searchingText,
  searchPlaceholder,
  selectedText,
  status = "success",
  value,
}: FacetMultiselectProps) {
  const t = useTranslations("common.filters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const triggerId = useId();
  const labelId = `${triggerId}-label`;
  const valueId = `${triggerId}-value`;
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [pinnedOnOpen, setPinnedOnOpen] = useState<ReadonlySet<string>>(() => new Set(value));
  const selected = new Set(value);
  const searchesOnServer = onSearchChange !== undefined;
  const orderedOptions = [
    ...options.filter((option) => pinnedOnOpen.has(option.value)),
    ...options.filter((option) => !pinnedOnOpen.has(option.value)),
  ];
  const notice = listNotice();

  function labelOf(optionValue: string) {
    const knownLabel =
      options.find((option) => option.value === optionValue)?.label ?? resolveLabel?.(optionValue);
    if (knownLabel !== undefined) return knownLabel;
    if (status === "pending") return tCommon("loading");
    return fallbackLabel?.(optionValue) ?? tUnavailable("value");
  }

  function listNotice(): ListNotice {
    if (status === "error") return "error";
    if (status === "pending" && options.length === 0) return "loading";
    return "empty";
  }

  function emptyMessage() {
    if (isSearching === true) return searchingText ?? tCommon("loading");
    if (term.trim() !== "") return t("noResults");
    return emptyText ?? t("emptyScope");
  }

  function triggerText() {
    const [onlyValue] = value;
    if (onlyValue === undefined) return placeholder;
    if (value.length === 1) return labelOf(onlyValue);
    return selectedText(value.length);
  }

  function statusText() {
    if (!open) return "";
    if (notice === "error") return t("loadError");
    if (notice === "loading") return tCommon("loading");
    if (isSearching === true && searchingText !== undefined) return searchingText;
    if (orderedOptions.length === 0) return emptyMessage();
    return "";
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    onOpenChange?.(next);
    if (next) {
      setPinnedOnOpen(new Set(value));
      return;
    }
    setTerm("");
    onSearchChange?.("");
  }

  function handleTermChange(next: string) {
    setTerm(next);
    onSearchChange?.(next);
  }

  function remove(optionValue: string) {
    onValueChange(value.filter((item) => item !== optionValue));
  }

  function toggle(optionValue: string) {
    if (selected.has(optionValue)) {
      remove(optionValue);
      return;
    }
    onValueChange([...value, optionValue]);
  }

  return (
    <div className="flex flex-col gap-2">
      <Popover onOpenChange={handleOpenChange} open={open}>
        <PopoverTrigger asChild>
          <Button
            aria-labelledby={`${labelId} ${valueId}`}
            className={cn("h-10 w-full justify-between max-sm:h-11", FIELD_TRIGGER_BORDER)}
            type="button"
            variant="secondary"
          >
            <span className="sr-only" id={labelId}>
              {label}
            </span>
            <span
              className={cn("truncate", value.length === 0 && "text-muted-foreground")}
              id={valueId}
            >
              {triggerText()}
            </span>
            <UiIcon
              className={cn("shrink-0 transition-transform", open && "rotate-180")}
              name="chevron-down"
              size={16}
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-(--radix-popover-trigger-width) p-0">
          <Command label={label} shouldFilter={!searchesOnServer}>
            <CommandInput
              onValueChange={handleTermChange}
              placeholder={searchPlaceholder}
              value={term}
            />
            <FacetListNotice notice={notice} onRetry={onRetry} />
            <CommandList label={label}>
              {notice === "empty" ? <CommandEmpty>{emptyMessage()}</CommandEmpty> : null}
              {orderedOptions.map((option) => (
                <CommandItem
                  aria-checked={selected.has(option.value)}
                  className="cursor-pointer gap-2.5"
                  data-checked={selected.has(option.value)}
                  key={option.value}
                  keywords={[option.label]}
                  onSelect={() => toggle(option.value)}
                  value={option.value}
                >
                  <Checkbox
                    aria-hidden
                    checked={selected.has(option.value)}
                    className="pointer-events-none"
                    tabIndex={-1}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">{option.label}</span>
                  {option.count === undefined ? null : (
                    <Badge
                      className={cn(
                        "min-w-8 justify-center tabular-nums",
                        option.count === 0 && "text-muted-foreground",
                      )}
                      variant={option.count === 0 ? "outline" : "primary"}
                    >
                      {option.count}
                    </Badge>
                  )}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {value.length > 0 && !hideSelection ? (
        <ul aria-label={label} className="flex flex-wrap gap-1.5">
          {value.map((selectedValue) => {
            const selectedLabel = labelOf(selectedValue);
            return (
              <li
                className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-tag py-0.5 pr-0.5 pl-3 text-sm font-medium text-tag-foreground"
                key={selectedValue}
              >
                <span className="truncate">{selectedLabel}</span>
                <button
                  aria-label={t("removeOption", { label: selectedLabel })}
                  className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full border border-transparent text-tag-foreground opacity-60 transition-[opacity,background-color] hover:bg-ink/10 hover:opacity-100 focus-visible:border-ring focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  onClick={() => remove(selectedValue)}
                  type="button"
                >
                  <UiIcon className="size-3" name="x" size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      <span className="sr-only" role="status">
        {statusText()}
      </span>
    </div>
  );
}

function FacetListNotice({ notice, onRetry }: { notice: ListNotice; onRetry?: () => void }) {
  const t = useTranslations("common.filters");
  const tCommon = useTranslations("common");

  switch (notice) {
    case "empty":
      return null;
    case "error":
      return (
        <div className="flex flex-col items-center gap-2 px-3 py-6 text-center text-sm">
          <span className="text-error">{t("loadError")}</span>
          {onRetry === undefined ? null : (
            <Button
              onClick={onRetry}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") event.stopPropagation();
              }}
              size="sm"
              type="button"
              variant="secondary"
            >
              {t("retry")}
            </Button>
          )}
        </div>
      );
    case "loading":
      return (
        <div className="py-6 text-center text-sm text-muted-foreground">{tCommon("loading")}</div>
      );
    default:
      return assertNever(notice);
  }
}
