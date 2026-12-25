"use client";

import { ArrowUpDown, X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { FIELD_TRIGGER_BORDER } from "@/components/ui/field-trigger-border";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";

type MobileSortGroup<TValue extends string> = {
  key: string;
  label?: string;
  options: MobileSortOption<TValue>[];
};

type MobileSortOption<TValue extends string> = {
  disabledHint?: string;
  label: string;
  value: TValue;
};

type MobileSortRow<TValue extends string> = MobileSortOption<TValue> & {
  groupKey: string;
  groupLabel?: string;
};

type MobileSortSheetProps<TValue extends string> = {
  className?: string;
  closeLabel: string;
  description: string;
  groups: MobileSortGroup<TValue>[];
  id: string;
  label: string;
  onChange: (value: TValue) => void;
  title: string;
  triggerLabel: string;
  unavailableHint?: string;
  value: TValue;
};

export function groupMobileSortRows<TValue extends string>(
  rows: readonly MobileSortRow<TValue>[],
): MobileSortGroup<TValue>[] {
  const groups: MobileSortGroup<TValue>[] = [];

  for (const { groupKey, groupLabel, ...option } of rows) {
    const group = groups.find((candidate) => candidate.key === groupKey);
    if (group !== undefined) {
      group.options.push(option);
      continue;
    }
    groups.push({
      key: groupKey,
      options: [option],
      ...(groupLabel === undefined ? {} : { label: groupLabel }),
    });
  }

  return groups;
}

export function MobileSortSheet<TValue extends string>({
  className,
  closeLabel,
  description,
  groups,
  id,
  label,
  onChange,
  title,
  triggerLabel,
  unavailableHint,
  value,
}: MobileSortSheetProps<TValue>) {
  const [open, setOpen] = useState(false);
  const unavailableHintId = `${id}-unavailable`;

  function selectOption(next: TValue) {
    setOpen(false);
    if (next !== value) onChange(next);
  }

  return (
    <Drawer autoFocus onOpenChange={setOpen} open={open}>
      <DrawerTrigger asChild>
        <Button
          aria-describedby={unavailableHint === undefined ? undefined : unavailableHintId}
          aria-label={`${label}: ${triggerLabel}`}
          className={cn("h-10 min-w-0 flex-1 px-3", FIELD_TRIGGER_BORDER, className)}
          type="button"
          variant="outline"
        >
          <ArrowUpDown className="shrink-0" />
          <span className="truncate">{triggerLabel}</span>
        </Button>
      </DrawerTrigger>
      {unavailableHint === undefined ? null : (
        <span hidden id={unavailableHintId}>
          {unavailableHint}
        </span>
      )}
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[88dvh] [&>:first-child]:w-9 [&>:first-child]:bg-border">
        <div className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border px-5">
          <ArrowUpDown aria-hidden className="size-5 shrink-0 text-primary" />
          <DrawerTitle className="flex-1 text-left font-heading text-lg font-semibold text-ink">
            {title}
          </DrawerTitle>
          <DrawerDescription className="sr-only">
            {unavailableHint === undefined ? description : `${description} ${unavailableHint}`}
          </DrawerDescription>
          <DrawerClose asChild>
            <Button
              aria-label={closeLabel}
              className="-mr-2.5 size-10 shrink-0 text-muted-foreground hover:bg-transparent hover:text-ink"
              size="icon"
              variant="ghost"
            >
              <X />
            </Button>
          </DrawerClose>
        </div>

        <ToggleGroup
          className="w-full flex-col items-stretch overflow-y-auto rounded-none px-5 py-1 pb-[calc(2rem+env(safe-area-inset-bottom))]"
          orientation="vertical"
          spacing={2}
          type="single"
          value={value}
        >
          {groups.map((group, index) => (
            <div
              aria-labelledby={group.label === undefined ? undefined : `${id}-group-${group.key}`}
              className={cn("flex flex-col gap-1.5 py-3", index > 0 && "border-t border-border")}
              key={group.key}
              role={group.label === undefined ? undefined : "group"}
            >
              {group.label === undefined ? null : (
                <p
                  className="px-3 text-[0.6875rem] font-semibold tracking-[0.04em] text-muted-foreground uppercase"
                  id={`${id}-group-${group.key}`}
                >
                  {group.label}
                </p>
              )}
              <div className="flex flex-col gap-1">
                {group.options.map((option) => (
                  <ToggleGroupItem
                    aria-describedby={
                      option.disabledHint === undefined ? undefined : `${id}-${option.value}-hint`
                    }
                    className={cn(
                      "h-auto min-h-11 w-full justify-start gap-3 rounded-lg px-3 py-1.5 text-left leading-none font-normal whitespace-normal text-foreground transition-colors select-none data-[state=on]:bg-primary/10 data-[state=on]:font-medium data-[state=on]:text-ink",
                      option.disabledHint === undefined
                        ? "cursor-pointer hover:bg-secondary/60"
                        : "cursor-not-allowed text-muted-foreground hover:bg-transparent hover:text-muted-foreground disabled:pointer-events-auto disabled:opacity-100",
                    )}
                    disabled={option.disabledHint !== undefined}
                    id={`${id}-${option.value}`}
                    key={option.value}
                    onClick={() => selectOption(option.value)}
                    value={option.value}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full border",
                        option.value === value
                          ? "border-primary bg-primary"
                          : "border-input dark:bg-control/30",
                        option.disabledHint !== undefined && "opacity-50",
                      )}
                    >
                      {option.value === value ? (
                        <span className="size-2 rounded-full bg-primary-foreground" />
                      ) : null}
                    </span>
                    <span className="flex flex-col gap-0.5">
                      {option.label}
                      {option.disabledHint === undefined ? null : (
                        <span
                          aria-hidden
                          className="text-xs text-muted-foreground"
                          id={`${id}-${option.value}-hint`}
                        >
                          {option.disabledHint}
                        </span>
                      )}
                    </span>
                  </ToggleGroupItem>
                ))}
              </div>
            </div>
          ))}
        </ToggleGroup>
      </DrawerContent>
    </Drawer>
  );
}
