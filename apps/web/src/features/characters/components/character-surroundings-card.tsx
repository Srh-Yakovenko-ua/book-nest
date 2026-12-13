"use client";

import type { Nullable, RelationshipCategory } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type {
  CharacterRelationshipSummaryQuery,
  CharacterRelationshipSummaryView,
} from "@/features/character-relationships";

import { CharacterRelationshipSummary } from "@/features/character-relationships";
import { assertNever } from "@/lib/assert-never";

import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type { CharacterRailScope } from "../model/character-rail-scope";

import { bookExploreStateOf } from "../model/character-explore-state";
import { CharacterRailCard } from "./character-rail-card";
import { CharacterRailScopeLine } from "./character-rail-scope-line";

type CharacterSurroundingsCardProps = SurroundingsSources & {
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onCreate: () => void;
  onOpenCategory: (category: Nullable<RelationshipCategory>) => void;
};

type SurroundingsSources = {
  exploreSummary: CharacterExploreSummaryQuery;
  relationshipSummary: CharacterRelationshipSummaryQuery;
  scope: CharacterRailScope;
};

export function CharacterSurroundingsCard({
  exploreSummary,
  fallbackFocusRef,
  onCreate,
  onOpenCategory,
  relationshipSummary,
  scope,
}: CharacterSurroundingsCardProps) {
  const t = useTranslations("characters.page.hub");

  return (
    <CharacterRailCard
      scopeLine={<CharacterRailScopeLine scope={scope} />}
      title={t("relationshipsTitle")}
    >
      <CharacterRelationshipSummary
        fallbackFocusRef={fallbackFocusRef}
        onCreate={onCreate}
        onOpenCategory={onOpenCategory}
        scopeKind={scope.kind}
        summary={surroundingsOf({ exploreSummary, relationshipSummary, scope })}
      />
    </CharacterRailCard>
  );
}

function bookSurroundingsOf({
  bookId,
  query,
}: {
  bookId: string;
  query: CharacterExploreSummaryQuery;
}): CharacterRelationshipSummaryView {
  const state = bookExploreStateOf({ bookId, query });
  return state.kind === "ready" ? { kind: "ready", ...state.value.relationships } : state;
}

function globalSurroundingsOf(
  query: CharacterRelationshipSummaryQuery,
): CharacterRelationshipSummaryView {
  if (query.data !== undefined) {
    const { categoryCounts, relationshipCount, totalCount } = query.data;
    return { categoryCounts, kind: "ready", relatedCharacterCount: totalCount, relationshipCount };
  }
  return query.isError
    ? { kind: "error", onRetry: () => void query.refetch() }
    : { kind: "pending" };
}

function surroundingsOf({
  exploreSummary,
  relationshipSummary,
  scope,
}: SurroundingsSources): CharacterRelationshipSummaryView {
  switch (scope.kind) {
    case "book":
      return bookSurroundingsOf({ bookId: scope.appearance.bookId, query: exploreSummary });
    case "global":
      return globalSurroundingsOf(relationshipSummary);
    default:
      return assertNever(scope);
  }
}
