"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { Popover as PopoverPrimitive } from "radix-ui";
import * as React from "react";

import { UiIcon } from "@/components/icons";
import { PickerRetryItem } from "@/components/picker-status";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useLockedWheelScroll } from "@/hooks/use-locked-wheel-scroll";
import { useWrappedRows } from "@/hooks/use-wrapped-rows";
import { cn } from "@/lib/utils";

const COLLAPSED_CHIP_ROWS = 2;

type MultiselectGroup = {
  heading?: string;
  key: string;
  options: MultiselectOption[];
};

type MultiselectOption = {
  disabled?: boolean;
  group?: string;
  label: string;
  value: string;
};

type MultiselectProps = {
  "aria-describedby"?: string;
  "aria-labelledby"?: string;
  className?: string;
  disabled?: boolean;
  emptyText?: string;
  id?: string;
  limitHint?: string;
  onValueChange: (value: string[]) => void;
  options: MultiselectOption[];
  placeholder?: string;
  remote?: MultiselectRemote;
  searchPlaceholder?: string;
  selectedOptions?: MultiselectOption[];
  value: string[];
};

type MultiselectRemote = {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isLocked: (value: string) => boolean;
  onLoadMore: () => void;
  onQueryChange: (query: string) => void;
  onRetry: Nullable<() => void>;
  status: React.ReactNode;
};

function focusAfterChipRemoval(removeButton: HTMLButtonElement) {
  const root = removeButton.closest("[data-slot=multiselect]");
  if (root === null) return;
  const removeButtons = [
    ...root.querySelectorAll<HTMLButtonElement>(
      "[data-slot=multiselect-chip]:not([data-overflowing]) > [data-slot=multiselect-remove]",
    ),
  ];
  const removedIndex = removeButtons.indexOf(removeButton);
  const target =
    removeButtons[removedIndex + 1] ??
    removeButtons[removedIndex - 1] ??
    root.querySelector<HTMLButtonElement>("[data-slot=multiselect-trigger]");
  target?.focus();
}

function groupOptions(options: MultiselectOption[]): MultiselectGroup[] {
  const groups: MultiselectGroup[] = [];
  const byKey = new Map<string, MultiselectGroup>();

  for (const option of options) {
    const heading = option.group;
    const key = heading ?? "";
    let group = byKey.get(key);
    if (group === undefined) {
      group = { heading, key, options: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.options.push(option);
  }

  return groups;
}

function Multiselect({
  className,
  disabled,
  emptyText,
  id,
  limitHint,
  onValueChange,
  options,
  placeholder,
  remote,
  searchPlaceholder,
  selectedOptions: knownSelectedOptions = [],
  value,
  ...props
}: MultiselectProps) {
  const t = useTranslations("common.filters");
  const tPicker = useTranslations("common.picker");
  const triggerText = placeholder ?? tPicker("placeholder");
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [isExpanded, setExpanded] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const scrollRef = useLockedWheelScroll();

  const selectedOptions = value
    .map((selected) =>
      [...knownSelectedOptions, ...options].find((option) => option.value === selected),
    )
    .filter((option): option is MultiselectOption => option !== undefined);
  const { listRef, overflow } = useWrappedRows<HTMLDivElement>({
    itemsKey: selectedOptions.map((option) => `${option.value}:${option.label}`).join("|"),
    maxRows: COLLAPSED_CHIP_ROWS,
  });
  const visibleCount =
    overflow === null || isExpanded ? selectedOptions.length : Math.max(overflow.visibleCount, 1);
  const hiddenCount = Math.max(selectedOptions.length - visibleCount, 0);

  const changeQuery = (next: string) => {
    setQuery(next);
    remote?.onQueryChange(next);
  };

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) changeQuery("");
  };

  const toggle = (optionValue: string) => {
    const next = value.includes(optionValue)
      ? value.filter((item) => item !== optionValue)
      : [...value, optionValue];
    onValueChange(next);
  };

  const removeLast = () => {
    if (value.length === 0) return;
    onValueChange(value.slice(0, -1));
  };

  return (
    <PopoverPrimitive.Root onOpenChange={changeOpen} open={disabled ? false : open}>
      <PopoverPrimitive.Anchor asChild>
        <div
          aria-disabled={disabled || undefined}
          className={cn(
            "relative flex min-h-[2.875rem] flex-wrap items-center gap-1.5 rounded-lg border border-input bg-field py-[7px] pr-10 pl-2.5 transition-[border-color,box-shadow] has-[[data-slot=multiselect-trigger]:focus-visible]:border-ring has-[[data-slot=multiselect-trigger]:focus-visible]:ring-[3px] has-[[data-slot=multiselect-trigger]:focus-visible]:ring-ring/50 has-[[data-slot=multiselect-trigger]:hover]:not-aria-disabled:border-accent-border aria-disabled:cursor-not-allowed aria-disabled:bg-secondary aria-disabled:opacity-60 md:min-h-10 md:py-1",
            open && "border-ring ring-[3px] ring-ring/50",
            className,
          )}
          data-empty={selectedOptions.length === 0}
          data-slot="multiselect"
        >
          <PopoverPrimitive.Trigger asChild>
            <button
              aria-haspopup="listbox"
              aria-label={triggerText}
              className="absolute inset-0 z-0 cursor-pointer rounded-lg outline-none disabled:cursor-not-allowed"
              data-slot="multiselect-trigger"
              disabled={disabled}
              id={id}
              type="button"
              {...props}
            />
          </PopoverPrimitive.Trigger>
          <div
            className={cn(
              "pointer-events-none relative z-10 flex max-w-full min-w-0 flex-wrap gap-1.5 empty:hidden",
              hiddenCount > 0 && "overflow-hidden",
            )}
            ref={listRef}
            style={hiddenCount > 0 ? { maxHeight: overflow?.height } : undefined}
          >
            {selectedOptions.map((option, index) => (
              <span
                className={cn(
                  "pointer-events-auto inline-flex max-w-full items-center gap-1.5 rounded-full border border-border bg-tag py-1 pr-1.5 pl-2.5 text-sm font-medium text-tag-foreground max-md:py-0 max-md:pr-0",
                  index >= visibleCount && "invisible",
                )}
                data-overflowing={index >= visibleCount ? "" : undefined}
                data-slot="multiselect-chip"
                key={option.value}
              >
                <span className="min-w-0 wrap-anywhere">{option.label}</span>
                {disabled ? null : (
                  <button
                    aria-label={t("removeOption", { label: option.label })}
                    className="relative grid size-[17px] shrink-0 cursor-pointer place-items-center rounded-full text-tag-foreground opacity-60 transition-[opacity,background-color] after:absolute after:-inset-1 hover:bg-ink/10 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none max-md:size-11"
                    data-slot="multiselect-remove"
                    onClick={(event) => {
                      focusAfterChipRemoval(event.currentTarget);
                      toggle(option.value);
                    }}
                    type="button"
                  >
                    <UiIcon className="size-3" name="x" size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>
          {overflow === null ? null : (
            <Button
              aria-expanded={isExpanded}
              className="relative z-10 h-7 max-md:min-h-11"
              onClick={() => setExpanded((current) => !current)}
              size="sm"
              type="button"
              variant="ghost"
            >
              {isExpanded ? tPicker("showLess") : tPicker("showMore", { count: hiddenCount })}
            </Button>
          )}
          {selectedOptions.length === 0 ? (
            <span className="pointer-events-none relative z-0 min-w-[90px] flex-1 py-1 text-left text-base text-muted-foreground md:py-0.5">
              {triggerText}
            </span>
          ) : null}
          <UiIcon
            className={cn(
              "pointer-events-none absolute top-[14px] right-[14px] z-10 text-muted-foreground transition-transform md:top-2.5",
              open && "rotate-180",
            )}
            name="chevron-down"
            size={18}
          />
        </div>
      </PopoverPrimitive.Anchor>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          align="start"
          className="z-50 w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) origin-(--radix-popover-content-transform-origin) rounded-lg border border-border bg-popover p-0 text-popover-foreground shadow-pop outline-hidden data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            setTimeout(() => inputRef.current?.focus());
          }}
          sideOffset={6}
        >
          <Command
            className="bg-transparent"
            onKeyDown={(event) => {
              if (event.key === "Backspace" && query === "" && !event.repeat) removeLast();
            }}
            shouldFilter={remote === undefined}
          >
            <CommandInput
              onValueChange={changeQuery}
              placeholder={searchPlaceholder ?? tPicker("search")}
              ref={inputRef}
              value={query}
            />
            <CommandList ref={scrollRef}>
              {remote === undefined ? (
                <CommandEmpty>{emptyText ?? t("noResults")}</CommandEmpty>
              ) : null}
              {groupOptions(options).map((group) => (
                <CommandGroup
                  heading={group.heading}
                  key={group.key}
                  variant={group.heading === undefined ? "default" : "sectioned"}
                >
                  {group.options.map((option) => {
                    const selected = value.includes(option.value);
                    return (
                      <CommandItem
                        className="cursor-pointer max-md:min-h-11"
                        disabled={option.disabled || remote?.isLocked(option.value)}
                        key={option.value}
                        keywords={[option.label]}
                        onSelect={() => toggle(option.value)}
                        value={option.value}
                      >
                        <span
                          className={cn(
                            "grid size-[18px] shrink-0 place-items-center rounded-[6px] border-[1.5px] border-border bg-card transition-colors",
                            selected && "border-primary bg-primary",
                          )}
                        >
                          <UiIcon
                            className={cn(
                              "size-3 text-primary-foreground opacity-0",
                              selected && "opacity-100",
                            )}
                            name="check"
                            size={12}
                          />
                        </span>
                        <span className="min-w-0 font-medium wrap-anywhere">{option.label}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
              {remote?.hasNextPage ? (
                <CommandItem
                  className="cursor-pointer justify-center max-md:min-h-11"
                  disabled={remote.isFetchingNextPage}
                  onSelect={remote.onLoadMore}
                  value="multiselect-load-more"
                >
                  {tPicker("loadMore")}
                </CommandItem>
              ) : null}
              {remote === undefined || remote.onRetry === null ? null : (
                <PickerRetryItem onRetry={remote.onRetry} />
              )}
            </CommandList>
            {remote?.status}
            {limitHint === undefined ? null : (
              <p className="px-3 py-2 text-sm text-muted-foreground" role="status">
                {limitHint}
              </p>
            )}
          </Command>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}

export { Multiselect, type MultiselectOption };
