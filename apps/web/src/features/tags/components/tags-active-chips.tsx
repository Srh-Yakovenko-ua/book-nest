"use client";

import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { ActiveFilters } from "@/components/catalog/active-filters";

import type { UseTagQueryResult } from "../model/use-tag-query";

import { committedTagSearch } from "../model/tags-query";

type TagsActiveChipsProps = {
  query: UseTagQueryResult;
};

export function TagsActiveChips({ query }: TagsActiveChipsProps) {
  const t = useTranslations("tags.activeFilters");
  const tType = useTranslations("tags.types");
  const tColor = useTranslations("tags.colors");
  const { state } = query;
  const search = committedTagSearch(state.q);

  const chips: ActiveFilterChip[] = [
    ...(search === ""
      ? []
      : [{ key: "q", label: t("search", { query: search }), onRemove: query.clearSearch }]),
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

  return <ActiveFilters chips={chips} onClearAll={query.clearAll} />;
}
