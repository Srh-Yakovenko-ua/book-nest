"use client";

import { useTranslations } from "next-intl";

import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";

import { CHARACTERS_CATALOG_SORTS, type CharactersCatalogSort } from "./characters-catalog-query";

export function useCharactersCatalogSortOptions(): CollectionSortOption<CharactersCatalogSort>[] {
  const t = useTranslations("characters.catalog");

  return CHARACTERS_CATALOG_SORTS.map((value) => ({
    label: t(`sort.${value}`),
    triggerLabel: t(`sortTrigger.${value}`),
    value,
  }));
}
