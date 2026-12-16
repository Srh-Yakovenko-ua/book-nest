"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import type { RelationshipBookOption } from "./relationship-adapter";
import type { UseRelationshipListQueryResult } from "./use-relationship-list-query";

import { toRelationshipAdvancedFilters } from "./relationship-list-query";
import { useRelationshipLabels } from "./use-relationship-labels";

type UseRelationshipFilterChipsOptions = {
  bookOptions: Nullable<readonly RelationshipBookOption[]>;
  query: UseRelationshipListQueryResult;
};

export function useRelationshipFilterChips({
  bookOptions,
  query,
}: UseRelationshipFilterChipsOptions): ActiveFilterChip[] {
  const tCanonical = useTranslations("relationships.filters.canonical");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const labels = useRelationshipLabels();
  const { state } = query;
  const advanced = toRelationshipAdvancedFilters(state);

  const chips: ActiveFilterChip[] = [];

  for (const value of state.relType) {
    chips.push({
      key: `type:${value}`,
      label: labels.type(value),
      onRemove: () =>
        query.setAdvancedFilters({
          ...advanced,
          relType: state.relType.filter((item) => item !== value),
        }),
    });
  }

  for (const value of state.relStatus) {
    chips.push({
      key: `status:${value}`,
      label: labels.status(value),
      onRemove: () =>
        query.setAdvancedFilters({
          ...advanced,
          relStatus: state.relStatus.filter((item) => item !== value),
        }),
    });
  }

  if (state.relCanon !== null) {
    chips.push({
      key: "canonical",
      label: state.relCanon === "true" ? tCanonical("canonical") : tCanonical("nonCanonical"),
      onRemove: () => query.setAdvancedFilters({ ...advanced, relCanon: null }),
    });
  }

  if (state.relBook !== null) {
    const bookId = state.relBook;
    const unresolvedBookLabel = bookOptions === null ? tCommon("loading") : tUnavailable("book");
    chips.push({
      key: "book",
      label: bookOptions?.find((book) => book.id === bookId)?.title ?? unresolvedBookLabel,
      onRemove: () => query.setAdvancedFilters({ ...advanced, relBook: null }),
    });
  }

  return chips;
}
