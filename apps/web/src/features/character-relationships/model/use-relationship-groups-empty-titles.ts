"use client";

import { useTranslations } from "next-intl";

import type { RelationshipListQueryState } from "./relationship-list-query";

import { toRelationshipNoResultsReason } from "./relationship-list-query";

export type RelationshipGroupsEmptyTitles = Record<"emptyScope" | "noResults", string>;

export function useRelationshipGroupsEmptyTitles(
  state: RelationshipListQueryState,
): RelationshipGroupsEmptyTitles {
  const t = useTranslations("relationships");

  return {
    emptyScope: t("list.empty.readingScope.title"),
    noResults: t(`groups.noResults.${toRelationshipNoResultsReason(state)}.title`),
  };
}
