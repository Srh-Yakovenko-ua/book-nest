"use client";

import type { CharacterRelationshipListItemView } from "@app/shared";

import { useTranslations } from "next-intl";

import type { EmptyStateAction, EmptyStateEntry } from "@/lib/empty-states";

import { EmptyState } from "@/components/empty-state";
import { InfiniteScrollFooter } from "@/components/infinite-scroll-footer";
import { infiniteScrollStateOf } from "@/hooks/use-infinite-scroll-sentinel";
import { assertNever } from "@/lib/assert-never";
import { cn } from "@/lib/utils";

import type { useRelationshipList } from "../api/use-relationship-list";
import type { RelationshipActions } from "../model/relationship-adapter";
import type { BookOrSeriesRelationshipScope } from "../model/relationship-scope";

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

export type RelationshipListView = "emptyScope" | "error" | "loading" | "noResults" | "results";

type RelationshipListContentProps = {
  actions: RelationshipActions;
  emptyScope?: RelationshipEmptyScope;
  items: CharacterRelationshipListItemView[];
  list: RelationshipListQuery;
  onClearCriteria: () => void;
  onCreate?: () => void;
  onOpen: (relationshipId: string) => void;
  onRetry: () => void;
  scope: BookOrSeriesRelationshipScope;
  totalCount: number;
  view: RelationshipListView;
};

type RelationshipListLoadState = {
  isLoadingError: boolean;
  isPending: boolean;
};

type RelationshipListQuery = ReturnType<typeof useRelationshipList>;

export function RelationshipListContent({
  actions,
  emptyScope,
  items,
  list,
  onClearCriteria,
  onCreate,
  onOpen,
  onRetry,
  scope,
  totalCount,
  view,
}: RelationshipListContentProps) {
  const t = useTranslations("relationships.list");
  const createAction: EmptyStateAction | undefined =
    onCreate === undefined ? undefined : { icon: "plus", label: t("empty.create") };
  const emptyState =
    emptyScope?.kind === "custom"
      ? emptyScope
      : {
          onPrimary: onCreate,
          state: {
            desc: t(`empty.${scope.kind}.description`),
            illu: "character-relationships/person-guided-start",
            primary: createAction,
            title: t(`empty.${scope.kind}.title`),
          } satisfies EmptyStateEntry,
        };

  function renderView() {
    switch (view) {
      case "emptyScope":
        return <EmptyState onPrimary={emptyState.onPrimary} state={emptyState.state} />;
      case "error":
        return (
          <RelationshipsErrorState
            description={t("error.description")}
            onRetry={onRetry}
            retryLabel={t("error.retry")}
            title={t("error.title")}
          />
        );
      case "loading":
        return (
          <div className={RELATIONSHIP_LIST_GRID.className}>
            {Array.from({ length: RELATIONSHIP_LIST_GRID.skeletonCount }, (_, index) => (
              <RelationshipCardSkeleton key={index} />
            ))}
          </div>
        );
      case "noResults":
        return (
          <EmptyState
            onPrimary={onClearCriteria}
            state={{
              desc: t("noResults.description"),
              illu: "empty-search",
              primary: { icon: "x", label: t("noResults.clear") },
              title: t("noResults.title"),
            }}
          />
        );
      case "results":
        return (
          <div className="flex flex-col gap-4">
            <ul className={RELATIONSHIP_LIST_GRID.className}>
              {items.map((item) => (
                <li className="flex min-w-0" key={item.relationship.id}>
                  <RelationshipCard
                    actions={actions}
                    focusCharacterId={null}
                    item={item}
                    onOpen={onOpen}
                  />
                </li>
              ))}
            </ul>
            <InfiniteScrollFooter
              allShownLabel={t("allShown")}
              errorLabel={t("loadMoreError")}
              onLoadMore={() => void list.fetchNextPage()}
              state={infiniteScrollStateOf(list)}
            />
          </div>
        );
      default:
        return assertNever(view);
    }
  }

  return (
    <>
      <p
        aria-busy={view === "loading"}
        aria-live="polite"
        className={cn("text-sm text-muted-foreground", view !== "results" && "sr-only")}
        role="status"
      >
        {view === "loading" ? t("loading") : null}
        {view === "results" ? t("count", { count: totalCount }) : null}
      </p>
      {renderView()}
    </>
  );
}

export function toEmptyScopeView(
  emptyScope: RelationshipEmptyScope | undefined,
): Extract<RelationshipListView, "emptyScope" | "error" | "loading"> {
  if (emptyScope === undefined) return "emptyScope";
  switch (emptyScope.kind) {
    case "custom":
      return "emptyScope";
    case "error":
      return "error";
    case "loading":
      return "loading";
    default:
      return assertNever(emptyScope);
  }
}

export function toRelationshipListView({
  hasActiveCriteria,
  list,
  resultCount,
}: {
  hasActiveCriteria: boolean;
  list: RelationshipListLoadState;
  resultCount: number;
}): RelationshipListView {
  if (list.isLoadingError) return "error";
  if (list.isPending) return "loading";
  if (resultCount > 0) return "results";
  return hasActiveCriteria ? "noResults" : "emptyScope";
}
