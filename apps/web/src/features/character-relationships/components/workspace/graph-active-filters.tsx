"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { ActiveFilterPill, ActiveFiltersClearAll } from "@/components/catalog/active-filters";

export type GraphActiveFilterChip = {
  key: string;
  label: string;
  onRemove: () => void;
};

type GraphActiveFiltersProps = {
  chips: readonly GraphActiveFilterChip[];
  filtersTriggerId: string;
  onClearAll: () => void;
};

export function GraphActiveFilters({
  chips,
  filtersTriggerId,
  onClearAll,
}: GraphActiveFiltersProps) {
  const t = useTranslations("common.filters");
  const group = useRef<HTMLDivElement>(null);
  if (chips.length === 0) return null;

  return (
    <div
      aria-label={t("activeLabel")}
      className="flex min-w-0 flex-wrap items-center gap-2"
      ref={group}
      role="group"
    >
      {chips.map((chip, index) => (
        <ActiveFilterPill
          key={chip.key}
          label={chip.label}
          onRemove={() => {
            chip.onRemove();
            focusChipSoon({ group: group.current, index, triggerId: filtersTriggerId });
          }}
          removeLabel={t("removeFilter", { label: chip.label })}
        />
      ))}
      <ActiveFiltersClearAll
        onClick={() => {
          onClearAll();
          focusChipSoon({ group: null, index: 0, triggerId: filtersTriggerId });
        }}
      >
        {t("clearAll")}
      </ActiveFiltersClearAll>
    </div>
  );
}

function focusChipSoon({
  group,
  index,
  triggerId,
}: {
  group: Nullable<HTMLDivElement>;
  index: number;
  triggerId: string;
}): void {
  requestAnimationFrame(() => {
    const chips =
      group === null || !group.isConnected
        ? []
        : [
            ...group.querySelectorAll<HTMLButtonElement>(
              'button[data-slot="active-filter-remove"]',
            ),
          ];
    const next = chips[Math.min(index, chips.length - 1)];
    (next ?? document.getElementById(triggerId))?.focus();
  });
}
