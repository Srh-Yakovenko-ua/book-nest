"use client";

import { useTranslations } from "next-intl";

import { FilterSection } from "@/components/filters/filter-section";
import { UiIcon } from "@/components/icons";
import { ChipGroup } from "@/components/ui/chip-group";
import { bookFormats, ownershipStatuses, readingStatuses } from "@/lib/book-status";

type BookFormatFilterProps<TFormat extends BookFormatValue> = {
  onValueChange: (value: TFormat[]) => void;
  options: readonly TFormat[];
  value: TFormat[];
};

type BookFormatValue = (typeof bookFormats)[number]["value"];

type OwnershipStatusFilterFieldProps<TOwner extends OwnershipStatusValue> =
  StatusFilterFieldProps<TOwner> & {
    optionLabels?: Partial<Record<OwnershipStatusValue, string>>;
  };

type OwnershipStatusValue = (typeof ownershipStatuses)[number]["value"];

type ReadingStatusValue = (typeof readingStatuses)[number]["value"];

type StatusFilterFieldProps<TValue extends string> = {
  label: string;
  onChange: (next: TValue[]) => void;
  options: readonly TValue[];
  value: TValue[];
};

export function BookFormatFilter<TFormat extends BookFormatValue>({
  onValueChange,
  options,
  value,
}: BookFormatFilterProps<TFormat>) {
  const t = useTranslations("books.format");
  const tOptions = useTranslations("books.format.options");
  const title = t("filterTitle");

  return (
    <FilterSection title={title}>
      <ChipGroup
        label={title}
        mode="multi"
        onValueChange={(next) => onValueChange(options.filter((option) => next.includes(option)))}
        options={options.map((option: BookFormatValue) => {
          const entry = bookFormats.find((item) => item.value === option);
          return {
            icon: entry ? <UiIcon name={entry.icon} /> : undefined,
            label: tOptions(option),
            value: option,
          };
        })}
        size="sm"
        value={value}
      />
    </FilterSection>
  );
}

export function OwnershipStatusFilterField<TOwner extends OwnershipStatusValue>({
  label,
  onChange,
  optionLabels,
  options,
  value,
}: OwnershipStatusFilterFieldProps<TOwner>) {
  const tOwner = useTranslations("books.ownershipStatus.options");

  return (
    <FilterSection title={label}>
      <ChipGroup
        label={label}
        mode="multi"
        onValueChange={(next) => onChange(options.filter((option) => next.includes(option)))}
        options={options.map((option: OwnershipStatusValue) => {
          const entry = ownershipStatuses.find((item) => item.value === option);
          return {
            icon: entry ? <UiIcon name={entry.icon} /> : undefined,
            label: optionLabels?.[option] ?? tOwner(option),
            value: option,
          };
        })}
        size="sm"
        value={value}
      />
    </FilterSection>
  );
}

export function ReadingStatusFilterField<TStatus extends ReadingStatusValue>({
  label,
  onChange,
  options,
  value,
}: StatusFilterFieldProps<TStatus>) {
  const tStatus = useTranslations("books.readingStatus.options");

  return (
    <FilterSection title={label}>
      <ChipGroup
        label={label}
        mode="multi"
        onValueChange={(next) => onChange(options.filter((option) => next.includes(option)))}
        options={options.map((option: ReadingStatusValue) => {
          const entry = readingStatuses.find((item) => item.value === option);
          return {
            icon: entry ? <UiIcon name={entry.icon} /> : undefined,
            label: tStatus(option),
            value: option,
          };
        })}
        size="sm"
        value={value}
      />
    </FilterSection>
  );
}
