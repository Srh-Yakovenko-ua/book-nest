"use client";

import type { ComponentProps } from "react";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FIELD_TRIGGER_BORDER } from "@/components/ui/field-trigger-border";
import { cn } from "@/lib/utils";

type FilterTriggerProps = Omit<
  ComponentProps<typeof Button>,
  "asChild" | "children" | "loading" | "size" | "type" | "variant"
> & {
  activeCount: number;
};

export function FilterTrigger({ activeCount, className, ...props }: FilterTriggerProps) {
  const t = useTranslations("common.filters");
  const hasActive = activeCount > 0;

  return (
    <Button
      aria-label={hasActive ? t("triggerCount", { count: activeCount }) : undefined}
      className={cn(
        "h-10",
        FIELD_TRIGGER_BORDER,
        hasActive ? "max-sm:h-11 max-sm:min-w-11 max-sm:px-2.5" : "max-sm:size-11 max-sm:px-0",
        className,
      )}
      data-filter-trigger
      type="button"
      variant="secondary"
      {...props}
    >
      <UiIcon name="funnel" size={16} />
      <span className="max-sm:sr-only">{t("trigger")}</span>
      {hasActive ? (
        <Badge aria-hidden className="ml-0.5" variant="secondary">
          {activeCount}
        </Badge>
      ) : null}
    </Button>
  );
}
