"use client";

import { useTranslations } from "next-intl";

import type { RelationshipListQueryState } from "./relationship-list-query";
import type { CharacterRelationshipScope } from "./relationship-scope";

import { toRelationshipNoResultsReason } from "./relationship-list-query";
import { isGlobalCharacterScope } from "./relationship-scope";

export type RelationshipGroupsEmptyTitles = Record<"emptyScope" | "noResults", string>;

export function useRelationshipGroupsEmptyTitles({
  scope,
  state,
}: {
  scope: CharacterRelationshipScope;
  state: RelationshipListQueryState;
}): RelationshipGroupsEmptyTitles {
  const t = useTranslations("relationships");

  return {
    emptyScope: t(
      isGlobalCharacterScope(scope)
        ? "list.empty.character.title"
        : "list.empty.character.bookTitle",
    ),
    noResults: t(`groups.noResults.${toRelationshipNoResultsReason(state)}.title`),
  };
}
