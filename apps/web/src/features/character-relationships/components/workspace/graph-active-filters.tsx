"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { ActiveFilterPill, ActiveFiltersClearAll } from "@/components/catalog/active-filters";

const ACTIVE_FILTERS = {
  preview: 6,
} as const;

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
  const t = useTranslations("relationships.workspace.filters");
  const group = useRef<HTMLDivElement>(null);
  const [isExpanded, setExpanded] = useState(false);
  if (chips.length === 0) return null;

  const visibleChips = isExpanded ? chips : chips.slice(0, ACTIVE_FILTERS.preview);
  const hiddenCount = chips.length - visibleChips.length;

  return (
    <div
      aria-label={t("active")}
      className="flex flex-wrap items-center gap-2"
      ref={group}
      role="group"
    >
      {visibleChips.map((chip, index) => (
        <ActiveFilterPill
          key={chip.key}
          label={chip.label}
          onRemove={() => {
            chip.onRemove();
            focusChipSoon({ group: group.current, index, triggerId: filtersTriggerId });
          }}
          removeLabel={t("remove", { label: chip.label })}
        />
      ))}
      {hiddenCount > 0 ? (
        <button
          aria-label={t("moreLabel", { count: hiddenCount })}
          className="cursor-pointer rounded-full border border-border bg-tag px-3 py-1 text-sm font-medium text-tag-foreground transition-[background-color,border-color] hover:border-accent-border hover:bg-secondary focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          onClick={() => {
            setExpanded(true);
            focusChipSoon({
              group: group.current,
              index: ACTIVE_FILTERS.preview,
              triggerId: filtersTriggerId,
            });
          }}
          type="button"
        >
          {t("more", { count: hiddenCount })}
        </button>
      ) : null}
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
