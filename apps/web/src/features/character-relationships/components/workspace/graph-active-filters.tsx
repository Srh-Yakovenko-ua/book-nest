"use client";

import type { Nullable, RelationshipCategory, RelationshipType } from "@app/shared";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import { useRelationshipLabels } from "../../model/use-relationship-labels";

const ACTIVE_FILTERS = {
  preview: 6,
} as const;

type GraphActiveFiltersProps = {
  categories: RelationshipCategory[];
  filtersTriggerId: string;
  onChange: (filters: { categories: RelationshipCategory[]; types: RelationshipType[] }) => void;
  onReset: () => void;
  types: RelationshipType[];
};

export function GraphActiveFilters({
  categories,
  filtersTriggerId,
  onChange,
  onReset,
  types,
}: GraphActiveFiltersProps) {
  const t = useTranslations("relationships.workspace.filters");
  const labels = useRelationshipLabels();
  const group = useRef<HTMLDivElement>(null);
  const [isExpanded, setExpanded] = useState(false);
  if (categories.length === 0 && types.length === 0) return null;

  const chips = [
    ...categories.map((category) => ({
      key: `category:${category}`,
      label: labels.category(category),
      remove: () =>
        onChange({ categories: categories.filter((entry) => entry !== category), types }),
    })),
    ...types.map((type) => ({
      key: `type:${type}`,
      label: labels.type(type),
      remove: () => onChange({ categories, types: types.filter((entry) => entry !== type) }),
    })),
  ];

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
        <Button
          aria-label={t("remove", { label: chip.label })}
          className="h-7 gap-1 rounded-full px-2.5 text-xs"
          data-filter-chip=""
          key={chip.key}
          onClick={() => {
            chip.remove();
            focusChipSoon({ group: group.current, index, triggerId: filtersTriggerId });
          }}
          type="button"
          variant="secondary"
        >
          {chip.label}
          <UiIcon name="x" size={12} />
        </Button>
      ))}
      {hiddenCount > 0 ? (
        <Button
          aria-label={t("moreLabel", { count: hiddenCount })}
          className="h-7 rounded-full px-2.5 text-xs"
          onClick={() => {
            setExpanded(true);
            focusChipSoon({
              group: group.current,
              index: ACTIVE_FILTERS.preview,
              triggerId: filtersTriggerId,
            });
          }}
          type="button"
          variant="outline"
        >
          {t("more", { count: hiddenCount })}
        </Button>
      ) : null}
      <Button
        className="h-7 px-2 text-xs"
        onClick={() => {
          onReset();
          focusChipSoon({ group: null, index: 0, triggerId: filtersTriggerId });
        }}
        type="button"
        variant="ghost"
      >
        {t("reset")}
      </Button>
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
        : [...group.querySelectorAll<HTMLButtonElement>("button[data-filter-chip]")];
    const next = chips[Math.min(index, chips.length - 1)];
    (next ?? document.getElementById(triggerId))?.focus();
  });
}
