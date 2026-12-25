"use client";

import type { CharacterRelationshipListItemView } from "@app/shared";

import { useTranslations } from "next-intl";

import type { EmptyReason, ResolvedContentState } from "@/lib/content-state";
import type { EmptyStateAction, EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { RefreshingRegion } from "@/components/refreshing-region";
import { assertNever } from "@/lib/assert-never";

import type { RelationshipActions } from "../model/relationship-adapter";
import type { BookOrSeriesRelationshipScope } from "../model/relationship-scope";
import type { RelationshipNoResultsReset } from "../model/use-relationship-list-reset";

import { ownBookDetailsOf } from "../model/relationship-own-book-details";
import { useRelationshipNoResultsAction } from "../model/use-relationship-no-results-action";
import { RelationshipCard } from "./relationship-card";
import { RelationshipCardSkeleton } from "./relationship-card-skeleton";
import { RelationshipsErrorState } from "./relationships-error-state";

const RELATIONSHIP_LIST_GRID = {
  className: "grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start",
  skeletonCount: 4,
} as const;

export type RelationshipEmptyScope =
  | { kind: "custom"; onPrimary: () => void; state: EmptyStateEntry }
  | { kind: "error"; onRetry: () => void }
  | { kind: "loading" };

type RelationshipListContentProps = {
  actions: RelationshipActions;
  emptyScope?: RelationshipEmptyScope;
  hasActiveCriteria: boolean;
  items: CharacterRelationshipListItemView[];
  noResultsReset: RelationshipNoResultsReset;
  onCreate?: () => void;
  onLoadMore: () => void;
  onOpen: (relationshipId: string) => void;
  onRetry: () => void;
  scope: BookOrSeriesRelationshipScope;
  state: ResolvedContentState;
};

type ScopeEmptyProps = Pick<RelationshipListContentProps, "emptyScope" | "onCreate" | "scope"> & {
  reason: EmptyReason;
};

export function RelationshipListContent({
  actions,
  emptyScope,
  hasActiveCriteria,
  items,
  noResultsReset,
  onCreate,
  onLoadMore,
  onOpen,
  onRetry,
  scope,
  state,
}: RelationshipListContentProps) {
  const t = useTranslations("relationships.list");
  const noResultsAction = useRelationshipNoResultsAction(noResultsReset.kind);

  switch (state.base.kind) {
    case "empty":
      return hasActiveCriteria ? (
        <EmptyState
          onPrimary={noResultsReset.onReset}
          place="section"
          state={{
            desc: t("noResults.description"),
            illu: "empty-search",
            primary: noResultsAction,
            title: t("noResults.title"),
          }}
        />
      ) : (
        <ScopeEmpty
          emptyScope={emptyScope}
          onCreate={onCreate}
          reason={state.base.reason}
          scope={scope}
        />
      );
    case "error":
    case "restricted":
    case "unavailable":
      return <RelationshipListError onRetry={onRetry} />;
    case "loading":
      return <RelationshipListSkeleton />;
    case "ready":
      return (
        <div className="flex flex-col gap-4">
          <RefreshingRegion isRefreshing={state.activity.update === "updating-criteria"}>
            <ul className={RELATIONSHIP_LIST_GRID.className}>
              {items.map((item) => (
                <li className="flex min-w-0" key={item.relationship.id}>
                  <RelationshipCard
                    actions={actions}
                    focusCharacterId={null}
                    item={item}
                    onOpen={onOpen}
                    ownBookDetails={ownBookDetailsOf({
                      contextBookId: scope.kind === "book" ? scope.bookId : scope.contextBookId,
                      item,
                    })}
                  />
                </li>
              ))}
            </ul>
          </RefreshingRegion>
          <InfiniteScrollFooter
            allShownLabel={state.activity.allShown ? t("allShown") : undefined}
            autoLoad={state.activity.canLoadMore}
            errorLabel={t("loadMoreError")}
            onLoadMore={onLoadMore}
            state={state.activity.pagination}
          />
        </div>
      );
    default:
      return assertNever(state.base);
  }
}

function RelationshipListError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("relationships.list.error");

  return (
    <RelationshipsErrorState
      description={t("description")}
      onRetry={onRetry}
      retryLabel={t("retry")}
      title={t("title")}
    />
  );
}

function RelationshipListSkeleton() {
  return (
    <div className={RELATIONSHIP_LIST_GRID.className}>
      {Array.from({ length: RELATIONSHIP_LIST_GRID.skeletonCount }, (_, index) => (
        <RelationshipCardSkeleton key={index} />
      ))}
    </div>
  );
}

function ScopeEmpty({ emptyScope, onCreate, reason, scope }: ScopeEmptyProps) {
  const t = useTranslations("relationships.list.empty");
  const createAction: EmptyStateAction | undefined =
    onCreate === undefined ? undefined : { icon: "plus", label: t("create") };
  const copyKey = reason === "initial" ? scope.kind : "readingScope";

  if (emptyScope === undefined) {
    return (
      <EmptyState
        onPrimary={onCreate}
        place="section"
        state={{
          desc: t(`${copyKey}.description`),
          illu: "character-relationships/person-guided-start",
          primary: createAction,
          title: t(`${copyKey}.title`),
        }}
      />
    );
  }

  switch (emptyScope.kind) {
    case "custom":
      return (
        <EmptyState onPrimary={emptyScope.onPrimary} place="section" state={emptyScope.state} />
      );
    case "error":
      return <RelationshipListError onRetry={emptyScope.onRetry} />;
    case "loading":
      return <RelationshipListSkeleton />;
    default:
      return assertNever(emptyScope);
  }
}
