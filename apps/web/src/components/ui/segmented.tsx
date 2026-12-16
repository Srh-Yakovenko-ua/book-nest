"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import * as React from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const segmentedVariants = cva(
  "inline-flex w-fit items-center rounded-full border border-border bg-field p-1 data-[block=true]:flex data-[block=true]:w-full",
  {
    variants: {
      tone: {
        surface: "",
        accent: "",
      },
      size: {
        default: "",
        toolbar: "h-10 shrink-0 items-stretch",
        touch: "shrink-0 items-stretch p-0.5",
        collection: "shrink-0 items-stretch p-0.5",
      },
    },
    defaultVariants: {
      tone: "surface",
      size: "default",
    },
  },
);

const segmentedItemVariants = cva(
  "inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap text-muted-foreground transition-colors outline-none select-none hover:not-data-[state=on]:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      tone: {
        surface:
          "data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-soft",
        accent: "data-[state=on]:bg-accent data-[state=on]:text-accent-foreground",
      },
      size: {
        default: "",
        toolbar: "py-0 max-sm:px-2.5",
        touch: "min-h-11 py-0 max-sm:px-2.5",
        collection:
          "relative min-w-11 px-3 py-0 max-sm:after:absolute max-sm:after:inset-x-0 max-sm:after:-inset-y-0.75 sm:min-w-10",
      },
    },
    defaultVariants: {
      tone: "surface",
      size: "default",
    },
  },
);

type SegmentedOption = {
  disabled?: boolean;
  hint?: string;
  icon?: React.ReactNode;
  label: React.ReactNode;
  value: string;
};

type SegmentedProps = VariantProps<typeof segmentedVariants> & {
  "aria-describedby"?: string;
  "aria-disabled"?: boolean;
  block?: boolean;
  className?: string;
  disabled?: boolean;
  label?: string;
  onValueChange: (value: string) => void;
  options: readonly SegmentedOption[];
  ref?: React.Ref<HTMLDivElement>;
  value: string;
};

function Segmented({
  "aria-describedby": ariaDescribedBy,
  "aria-disabled": ariaDisabled,
  block,
  className,
  disabled,
  label,
  onValueChange,
  options,
  ref,
  size,
  tone,
  value,
}: SegmentedProps) {
  const hintId = React.useId();

  return (
    <ToggleGroupPrimitive.Root
      aria-describedby={ariaDescribedBy}
      aria-disabled={ariaDisabled}
      aria-label={label}
      className={cn(segmentedVariants({ size, tone }), className)}
      data-block={block || undefined}
      data-size={size ?? "default"}
      data-slot="segmented"
      disabled={disabled}
      onValueChange={(next) => {
        if (next) onValueChange(next);
      }}
      ref={ref}
      type="single"
      value={value}
    >
      {options.map((option) => {
        const describedBy = option.hint === undefined ? undefined : `${hintId}-${option.value}`;
        const item = (
          <ToggleGroupPrimitive.Item
            aria-describedby={describedBy}
            className={cn(segmentedItemVariants({ size, tone }))}
            data-slot="segmented-item"
            data-value={option.value}
            disabled={option.disabled}
            key={option.value}
            value={option.value}
          >
            {option.icon}
            {option.label}
          </ToggleGroupPrimitive.Item>
        );
        if (option.hint === undefined) return item;
        return (
          <Tooltip key={option.value}>
            <TooltipTrigger asChild>
              <span className="flex flex-1" data-slot="segmented-hint">
                {item}
                <span hidden id={describedBy}>
                  {option.hint}
                </span>
              </span>
            </TooltipTrigger>
            <TooltipContent>{option.hint}</TooltipContent>
          </Tooltip>
        );
      })}
    </ToggleGroupPrimitive.Root>
  );
}

export { Segmented, segmentedItemVariants, segmentedVariants };
