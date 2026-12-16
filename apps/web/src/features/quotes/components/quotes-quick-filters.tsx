"use client";

import type { QuoteFilter } from "@app/shared";

import { useTranslations } from "next-intl";

import { ChipGroup } from "@/components/ui/chip-group";

import type { QuoteFilterCounts } from "../model/quote-options";

import { resolveQuoteFilterOptions } from "../model/quote-options";

type QuotesQuickFiltersProps = {
  counts: QuoteFilterCounts | undefined;
  countsPending: boolean;
  onChange: (value: QuoteFilter) => void;
  value: QuoteFilter;
};

export function QuotesQuickFilters({
  counts,
  countsPending,
  onChange,
  value,
}: QuotesQuickFiltersProps) {
  const t = useTranslations("quotes");
  const options = resolveQuoteFilterOptions(value);

  return (
    <ChipGroup
      countsPending={countsPending}
      label={t("toolbar.filterLabel")}
      mode="single"
      onValueChange={(next) => {
        const match = options.find((option) => option === next);
        if (match !== undefined) onChange(match);
      }}
      options={options.map((option) => ({
        count: counts?.[option],
        label: t(`filter.${option}`),
        value: option,
      }))}
      size="sm"
      value={value}
    />
  );
}
