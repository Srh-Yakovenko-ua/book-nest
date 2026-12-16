"use client";

import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { ActiveFilters } from "@/components/catalog/active-filters";

import type { UseTagQueryResult } from "../model/use-tag-query";

type TagsActiveChipsProps = {
  onClearAll: () => void;
  query: UseTagQueryResult;
};

export function TagsActiveChips({ onClearAll, query }: TagsActiveChipsProps) {
  const tType = useTranslations("tags.types");
  const tColor = useTranslations("tags.colors");
  const { state } = query;

  const chips: ActiveFilterChip[] = [
    ...state.type.map((type) => ({
      key: `type-${type}`,
      label: tType(type),
      onRemove: () => query.toggleType(type),
    })),
    ...state.color.map((color) => ({
      key: `color-${color}`,
      label: tColor(color),
      onRemove: () => query.toggleColor(color),
    })),
  ];

  return <ActiveFilters chips={chips} onClearAll={onClearAll} />;
}
