"use client";

import type { CharacterRelationshipGroupView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { EmptyStateAction } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { infiniteScrollStateOf } from "@/hooks/use-infinite-scroll-sentinel";
import { assertNever } from "@/lib/assert-never";

import type { useRelationshipGroups } from "../api/use-relationship-groups";
import type { RelationshipActions } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";
import type { RelationshipGroupsEmptyTitles } from "../model/use-relationship-groups-empty-titles";
import type { UseRelationshipListQueryResult } from "../model/use-relationship-list-query";
import type { RelationshipNoResultsReset } from "../model/use-relationship-list-reset";
import type { RelationshipListView } from "./relationship-list-content";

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
  addButtonRef: RefObject<Nullable<HTMLButtonElement>>;
  emptyTitles: RelationshipGroupsEmptyTitles;
  groups: CharacterRelationshipGroupView[];
  groupsQuery: ReturnType<typeof useRelationshipGroups>;
  noResultsReset: RelationshipNoResultsReset;
  onCreate?: () => void;
  onOpen: (relationshipId: string) => void;
  query: UseRelationshipListQueryResult;
  scope: CharacterRelationshipScope;
  view: RelationshipListView;
};

export function CharacterRelationshipGroupsContent({
  actions,
  addButtonRef,
  emptyTitles,
  groups,
  groupsQuery,
  noResultsReset,
  onCreate,
  onOpen,
  query,
  scope,
  view,
}: CharacterRelationshipGroupsContentProps) {
  const t = useTranslations("relationships");
  const noResultsAction = useRelationshipNoResultsAction(noResultsReset.kind);
  const createAction: EmptyStateAction | undefined =
    onCreate === undefined ? undefined : { icon: "plus", label: t("list.empty.create") };

  switch (view) {
    case "emptyScope":
      return (
        <EmptyState
          onPrimary={onCreate}
          primaryRef={addButtonRef}
          state={{
            desc: t("list.empty.character.description"),
            illu: "character-relationships/person-guided-start",
            primary: createAction,
            title: emptyTitles.emptyScope,
          }}
        />
      );
    case "error":
      return (
        <RelationshipsErrorState
          description={t("list.error.description")}
          onRetry={() => void groupsQuery.refetch()}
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
    case "noResults":
      return (
        <EmptyState
          onPrimary={noResultsReset.onReset}
          state={{
            desc: t(`groups.noResults.${toRelationshipNoResultsReason(query.state)}.description`),
            illu: "empty-search",
            primary: noResultsAction,
            title: emptyTitles.noResults,
          }}
        />
      );
    case "results":
      return (
        <div className="flex flex-col gap-4">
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
            allShownLabel={t("list.allShown")}
            errorLabel={t("list.loadMoreError")}
            onLoadMore={() => void groupsQuery.fetchNextPage()}
            state={infiniteScrollStateOf(groupsQuery)}
          />
        </div>
      );
    default:
      return assertNever(view);
  }
}
