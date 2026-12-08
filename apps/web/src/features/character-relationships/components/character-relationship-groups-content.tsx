"use client";

import type { CharacterRelationshipGroupView } from "@app/shared";

import { useTranslations } from "next-intl";

import type { EmptyStateAction } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { infiniteScrollStateOf } from "@/hooks/use-infinite-scroll-sentinel";
import { assertNever } from "@/lib/assert-never";

import type { useRelationshipGroups } from "../api/use-relationship-groups";
import type { RelationshipActions } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";
import type { RelationshipListView } from "./relationship-list-content";

import { RelationshipGroupCard } from "./relationship-group-card";
import { RelationshipGroupCardSkeleton } from "./relationship-group-card-skeleton";
import { RelationshipsErrorState } from "./relationships-error-state";

const RELATIONSHIP_GROUPS_GRID = {
  className: "grid grid-cols-1 gap-3 @xl:grid-cols-2",
  skeletonCount: 4,
} as const;

type CharacterRelationshipGroupsContentProps = {
  actions: RelationshipActions;
  groups: CharacterRelationshipGroupView[];
  groupsQuery: ReturnType<typeof useRelationshipGroups>;
  onClearCriteria: () => void;
  onCreate?: () => void;
  onOpen: (relationshipId: string) => void;
  scope: CharacterRelationshipScope;
  showsActiveStatus: boolean;
  view: RelationshipListView;
};

export function CharacterRelationshipGroupsContent({
  actions,
  groups,
  groupsQuery,
  onClearCriteria,
  onCreate,
  onOpen,
  scope,
  showsActiveStatus,
  view,
}: CharacterRelationshipGroupsContentProps) {
  const t = useTranslations("relationships");
  const createAction: EmptyStateAction | undefined =
    onCreate === undefined ? undefined : { icon: "plus", label: t("list.empty.create") };

  switch (view) {
    case "emptyScope":
      return (
        <EmptyState
          onPrimary={onCreate}
          state={{
            desc: t("list.empty.character.description"),
            illu: "character-relationships/person-guided-start",
            primary: createAction,
            title: t("list.empty.character.title"),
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
          onPrimary={onClearCriteria}
          state={{
            desc: t("list.noResults.description"),
            illu: "empty-search",
            primary: { icon: "x", label: t("list.noResults.clear") },
            title: t("groups.noResults.title"),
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
                    showsActiveStatus={showsActiveStatus}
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
