"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";

type QuotesHiddenSearchFieldProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

export function QuotesHiddenSearchField({
  checked,
  onCheckedChange,
}: QuotesHiddenSearchFieldProps) {
  const t = useTranslations("common.spoiler.hiddenSearch");
  const checkboxId = useId();
  const labelId = useId();
  const helpId = useId();

  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3" htmlFor={checkboxId}>
      <Checkbox
        aria-describedby={helpId}
        aria-labelledby={labelId}
        checked={checked}
        className="mt-0.5"
        id={checkboxId}
        onCheckedChange={(next) => onCheckedChange(next === true)}
      />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-foreground" id={labelId}>
          {t("label")}
        </span>
        <span className="text-xs text-muted-foreground" id={helpId}>
          {t("help")}
        </span>
      </span>
    </label>
  );
}
