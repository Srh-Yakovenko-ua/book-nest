"use client";

import { useTranslations } from "next-intl";

import type { RangeValue } from "@/lib/filters/range-validation";

import { NumberRangeField } from "@/components/filters/fields/number-range-field";
import { FilterSection } from "@/components/filters/filter-section";
import { ChipGroup } from "@/components/ui/chip-group";

import { isOrderTotalEditable } from "../../model/order-total-gate";

type CurrencyFilterFieldProps<TCurrency extends string> = {
  onChange: (next: TCurrency[]) => void;
  options: readonly TCurrency[];
  value: TCurrency[];
};

type OrderTotalFilterFieldProps = {
  currencies: readonly string[];
  onChange: (next: RangeValue<number>) => void;
  value: RangeValue<number>;
};

const ORDER_TOTAL_BOUNDS = { min: 0, step: 0.01 } as const;

export function CurrencyFilterField<TCurrency extends string>({
  onChange,
  options,
  value,
}: CurrencyFilterFieldProps<TCurrency>) {
  const t = useTranslations("delivery.advancedFilters.sections");
  const label = t("currency");

  return (
    <FilterSection title={label}>
      <ChipGroup
        label={label}
        mode="multi"
        onValueChange={(next) => onChange(options.filter((option) => next.includes(option)))}
        options={options.map((option) => ({ label: option, value: option }))}
        size="sm"
        value={value}
      />
    </FilterSection>
  );
}

export function OrderTotalFilterField({ currencies, onChange, value }: OrderTotalFilterFieldProps) {
  const t = useTranslations("delivery.advancedFilters");
  const label = t("sections.orderTotal");
  const isGated = !isOrderTotalEditable(currencies);

  return (
    <FilterSection
      description={isGated ? t("orderTotal.pickCurrency") : t("orderTotal.hint")}
      title={label}
    >
      <NumberRangeField
        disabled={isGated}
        maxLabel={t("orderTotal.max")}
        min={ORDER_TOTAL_BOUNDS.min}
        minLabel={t("orderTotal.min")}
        onChange={onChange}
        step={ORDER_TOTAL_BOUNDS.step}
        value={value}
      />
    </FilterSection>
  );
}
