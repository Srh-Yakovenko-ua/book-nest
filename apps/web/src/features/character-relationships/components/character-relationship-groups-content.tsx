"use client";

import type { CharacterRelationshipGroupView, Nullable } from "@app/shared";
import type { Ref } from "react";

import { useTranslations } from "next-intl";

import type { ResolvedContentState } from "@/lib/content-state";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { assertNever } from "@/lib/assert-never";

import type { useRelationshipGroups } from "../api/use-relationship-groups";
import type { RelationshipActions } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";
import type { RelationshipGroupsEmptyTitles } from "../model/use-relationship-groups-empty-titles";
import type { UseRelationshipListQueryResult } from "../model/use-relationship-list-query";
import type { RelationshipNoResultsReset } from "../model/use-relationship-list-reset";

import { toRelationshipNoResultsReason } from "../model/relationship-list-query";
import { useRelationshipNoResultsAction } from "../model/use-relationship-no-results-action";
import { RelationshipGroupCard } from "./relationship-group-card";
import { RelationshipGroupCardSkeleton } from "./relationship-group-card-skeleton";
import { RelationshipsErrorState } from "./relationships-error-state";

const RELATIONSHIP_GROUPS_GRID = {
  className: "grid grid-cols-1 gap-3 @xl:grid-cols-2",
  skeletonCount: 4,
} as const;

type CharacterRelationshipGroupsContentProps = {
  actions: RelationshipActions;
  content: ResolvedContentState;
  emptyTitles: RelationshipGroupsEmptyTitles;
  groups: CharacterRelationshipGroupView[];
  groupsQuery: ReturnType<typeof useRelationshipGroups>;
  noResultsReset: RelationshipNoResultsReset;
  onOpen: (relationshipId: string) => void;
  onRetry: () => void;
  onShowAllBooks: Nullable<() => void>;
  query: UseRelationshipListQueryResult;
  retryButtonRef: Ref<HTMLButtonElement>;
  scope: CharacterRelationshipScope;
};

export function CharacterRelationshipGroupsContent({
  actions,
  content,
  emptyTitles,
  groups,
  groupsQuery,
  noResultsReset,
  onOpen,
  onRetry,
  onShowAllBooks,
  query,
  retryButtonRef,
  scope,
}: CharacterRelationshipGroupsContentProps) {
  const t = useTranslations("relationships");
  const tRecovery = useTranslations("characters.page.hub.contextRecovery");
  const noResultsAction = useRelationshipNoResultsAction(noResultsReset.kind);
  const { activity, base } = content;
  const refetchError = (
    <RefetchErrorBanner
      state={
        activity.refetchFailed
          ? {
              isRetrying: activity.update === "refreshing",
              onRetry: () => void groupsQuery.refetch(),
            }
          : null
      }
    />
  );

  switch (base.kind) {
    case "empty":
      switch (base.reason) {
        case "combined":
        case "filters":
        case "search":
          return (
            <>
              {refetchError}
              <EmptyState
                onPrimary={noResultsReset.onReset}
                place="section"
                state={{
                  desc: t(
                    `groups.noResults.${toRelationshipNoResultsReason(query.state)}.description`,
                  ),
                  illu: "empty-search",
                  primary: noResultsAction,
                  title: emptyTitles.noResults,
                }}
              />
            </>
          );
        case "contextual":
        case "initial":
        case "neutral":
          return (
            <>
              {refetchError}
              <EmptyState
                onPrimary={onShowAllBooks ?? undefined}
                place="section"
                state={{
                  desc: t("list.empty.character.description"),
                  illu: "character-relationships/person-guided-start",
                  primary:
                    base.reason === "contextual" && onShowAllBooks !== null
                      ? { icon: "globe", label: tRecovery("showAllBooks") }
                      : undefined,
                  title: emptyTitles.emptyScope,
                }}
              />
            </>
          );
        default:
          return assertNever(base);
      }
    case "error":
    case "restricted":
    case "unavailable":
      return (
        <RelationshipsErrorState
          description={t("list.error.description")}
          onRetry={onRetry}
          retryButtonRef={retryButtonRef}
          retryLabel={t("list.error.retry")}
          title={t("list.error.title")}
        />
      );
    case "loading":
      return (
        <div className="@container">
          <div className={RELATIONSHIP_GROUPS_GRID.className}>
            {Array.from({ length: RELATIONSHIP_GROUPS_GRID.skeletonCount }, (_, index) => (
              <RelationshipGroupCardSkeleton key={index} />
            ))}
          </div>
        </div>
      );
    case "ready":
      return (
        <div className="flex flex-col gap-4">
          {refetchError}
          <div className="@container">
            <ul className={RELATIONSHIP_GROUPS_GRID.className}>
              {groups.map((group) => (
                <li className="flex min-w-0" key={group.counterpart.id}>
                  <RelationshipGroupCard
                    actions={actions}
                    group={group}
                    onOpen={onOpen}
                    scope={scope}
                    showsActiveStatus={query.state.relStatus.includes("active")}
                  />
                </li>
              ))}
            </ul>
          </div>
          <InfiniteScrollFooter
            allShownLabel={activity.allShown ? t("list.allShown") : undefined}
            autoLoad={activity.canLoadMore}
            errorLabel={t("list.loadMoreError")}
            onLoadMore={() => {
              if (activity.canLoadMore) void groupsQuery.fetchNextPage();
            }}
            state={activity.pagination}
          />
        </div>
      );
    default:
      return assertNever(base);
  }
}
