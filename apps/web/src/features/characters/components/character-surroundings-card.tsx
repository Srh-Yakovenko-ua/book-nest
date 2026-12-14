"use client";

import type { Nullable, RelationshipCategory } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";

import type {
  CharacterRelationshipSummaryEmptyLayout,
  CharacterRelationshipSummaryQuery,
  CharacterRelationshipSummaryView,
} from "@/features/character-relationships";

import { UiIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CharacterRelationshipSummary } from "@/features/character-relationships";
import { Link } from "@/i18n/navigation";
import { assertNever } from "@/lib/assert-never";

import type { CharacterExploreSummaryQuery } from "../model/character-explore-state";
import type { CharacterRailScope } from "../model/character-rail-scope";

import { useBookCharacterSummary } from "../api/use-book-character-summary";
import { RELATIONSHIP_PARTICIPANTS_MIN } from "../model/book-characters-availability";
import { bookExploreStateOf } from "../model/character-explore-state";
import { getBookCharactersPath } from "../model/character-routes";
import { CharacterRailCard } from "./character-rail-card";
import { CharacterRailScopeLine } from "./character-rail-scope-line";

type BookRailScope = Extract<CharacterRailScope, { kind: "book" }>;

type CharacterBookSurroundingsCardProps = Omit<CharacterSurroundingsCardProps, "scope"> & {
  scope: BookRailScope;
};

type CharacterSurroundingsCardProps = SurroundingsSources & {
  fallbackFocusRef: RefObject<Nullable<HTMLElement>>;
  onCreate: () => void;
  onOpenCategory: (category: Nullable<RelationshipCategory>) => void;
};

type SurroundingsCardProps = CharacterSurroundingsCardProps & {
  createAction?: ReactNode;
  emptyLayout: CharacterRelationshipSummaryEmptyLayout;
  scopeLine?: ReactNode;
  title: string;
};

type SurroundingsSources = {
  exploreSummary: CharacterExploreSummaryQuery;
  relationshipSummary: CharacterRelationshipSummaryQuery;
  scope: CharacterRailScope;
};

export function CharacterBookSurroundingsCard(props: CharacterBookSurroundingsCardProps) {
  const t = useTranslations("characters.page.hub.books");
  const { bookId } = props.scope.appearance;
  const bookCharacters = useBookCharacterSummary(bookId, {});

  return (
    <SurroundingsCard
      {...props}
      createAction={bookCreateActionOf({ bookCharacters, bookId })}
      emptyLayout="compact"
      title={t("surroundingsTitle")}
    />
  );
}

export function CharacterSurroundingsCard(props: CharacterSurroundingsCardProps) {
  const t = useTranslations("characters.page.hub");

  return (
    <SurroundingsCard
      {...props}
      emptyLayout="default"
      scopeLine={<CharacterRailScopeLine scope={props.scope} />}
      title={t("relationshipsTitle")}
    />
  );
}

function bookCreateActionOf({
  bookCharacters,
  bookId,
}: {
  bookCharacters: ReturnType<typeof useBookCharacterSummary>;
  bookId: string;
}): ReactNode {
  if (bookCharacters.isPending) return <Skeleton className="h-7 w-36" />;
  if (bookCharacters.isError) return undefined;
  if (bookCharacters.data.totalVisibleCharacters >= RELATIONSHIP_PARTICIPANTS_MIN) {
    return undefined;
  }
  return <RelationshipNeedsAnotherCharacter bookId={bookId} />;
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

function RelationshipNeedsAnotherCharacter({ bookId }: { bookId: string }) {
  const t = useTranslations("characters.page.hub.books.add");
  const tGuided = useTranslations("relationships.workspace.guided");

  return (
    <>
      <p className="text-sm text-muted-foreground">{t("needsAnotherCharacter")}</p>
      <Button asChild size="sm" variant="secondary">
        <Link href={getBookCharactersPath(bookId)}>
          <UiIcon name="users-round" size={14} />
          {tGuided("toCharacters")}
        </Link>
      </Button>
    </>
  );
}

function SurroundingsCard({
  createAction,
  emptyLayout,
  exploreSummary,
  fallbackFocusRef,
  onCreate,
  onOpenCategory,
  relationshipSummary,
  scope,
  scopeLine,
  title,
}: SurroundingsCardProps) {
  return (
    <CharacterRailCard scopeLine={scopeLine} title={title}>
      <CharacterRelationshipSummary
        createAction={createAction}
        emptyLayout={emptyLayout}
        fallbackFocusRef={fallbackFocusRef}
        onCreate={onCreate}
        onOpenCategory={onOpenCategory}
        scopeKind={scope.kind}
        summary={surroundingsOf({ exploreSummary, relationshipSummary, scope })}
      />
    </CharacterRailCard>
  );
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
