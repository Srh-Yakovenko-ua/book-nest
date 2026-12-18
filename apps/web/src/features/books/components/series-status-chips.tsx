"use client";

import type { SeriesStatus } from "@app/shared";

import { useTranslations } from "next-intl";

import { UiIcon } from "@/components/icons";
import { ChipGroup } from "@/components/ui/chip-group";
import { seriesStatuses } from "@/lib/book-status";

type SeriesStatusChipsProps = {
  label: string;
  onChange: (value: SeriesStatus) => void;
  value: SeriesStatus;
};

export function SeriesStatusChips({ label, onChange, value }: SeriesStatusChipsProps) {
  const tStatus = useTranslations("series.status");

  return (
    <ChipGroup
      label={label}
      mode="single"
      onValueChange={(next) => onChange(next as SeriesStatus)}
      options={seriesStatuses.map((option) => ({
        icon: <UiIcon name={option.icon} size={16} />,
        label: tStatus(option.value),
        value: option.value,
      }))}
      size="sm"
      value={value}
    />
  );
}
