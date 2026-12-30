"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { RefetchErrorState } from "@/components/refetch-error-banner";
import type { ContentVisibility } from "@/lib/content-state";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { collectionChrome } from "@/lib/collection-chrome";
import { contentResultsStatus } from "@/lib/collection-results";
import { resolveContentState, toContentRequest } from "@/lib/content-state";

import type {
  RelationshipAction,
  RelationshipBookOption,
  RelationshipEditAction,
  RelationshipRemoveBookDetailsAction,
} from "../model/relationship-adapter";
import type { RelationshipOwnerManagement } from "../model/relationship-owner";
import type { BookOrSeriesRelationshipScope, RelationshipScope } from "../model/relationship-scope";
import type { RelationshipEmptyScope } from "./relationship-list-content";

import { useRelationshipList } from "../api/use-relationship-list";
import { toRelationshipNoResultsReason } from "../model/relationship-list-query";
import { toRelationshipScopeKey } from "../model/relationship-scope";
import { toRelationshipScrollScope } from "../model/relationship-scroll-anchor";
import { useRelationshipListQuery } from "../model/use-relationship-list-query";
import { useRelationshipListReset } from "../model/use-relationship-list-reset";
import { useRelationshipScrollRestoration } from "../model/use-relationship-scroll-restoration";
import { CharacterRelationshipGroups } from "./character-relationship-groups";
import { RelationshipListContent } from "./relationship-list-content";
import { RelationshipListToolbar } from "./relationship-list-toolbar";
import { RelationshipOwnerList } from "./relationship-owner-list";
import { RelationshipResultsSection } from "./relationship-results-section";

type FlatRelationshipListProps = Omit<
  RelationshipListProps,
  "bookOptions" | "contextControl" | "scope" | "unfilteredTotal"
> & {
  scope: BookOrSeriesRelationshipScope;
};

type RelationshipListProps = {
  banner?: { message: string; state: Nullable<RefetchErrorState> };
  bookOptions?: readonly RelationshipBookOption[];
  contextControl?: ReactNode;
  emptyScope?: RelationshipEmptyScope;
  onCreate?: () => void;
  onDelete?: RelationshipAction;
  onEdit?: RelationshipEditAction;
  onOpen: RelationshipAction;
  onRemoveBookDetails?: RelationshipRemoveBookDetailsAction;
  ownerManagement?: RelationshipOwnerManagement;
  scope: RelationshipScope;
  unfilteredTotal?: Nullable<number>;
  visibility?: ContentVisibility;
};

export function RelationshipList({
  banner,
  bookOptions,
  contextControl,
  emptyScope,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  onRemoveBookDetails,
  ownerManagement,
  scope,
  unfilteredTotal = null,
  visibility,
}: RelationshipListProps) {
  const listProps = { onCreate, onDelete, onEdit, onOpen };

  if (scope.kind === "character") {
    return (
      <CharacterRelationshipGroups
        {...listProps}
        bookOptions={bookOptions ?? []}
        contextControl={contextControl}
        onRemoveBookDetails={onRemoveBookDetails}
        ownerManagement={ownerManagement}
        scope={scope}
        unfilteredTotal={unfilteredTotal}
      />
    );
  }
  if (ownerManagement?.isActive === true) {
    return (
      <RelationshipOwnerList
        actions={{ onDelete, onEdit }}
        anchor={ownerManagement.anchor}
        onReturn={ownerManagement.onReturn}
      />
    );
  }
  return (
    <FlatRelationshipList
      {...listProps}
      banner={banner}
      emptyScope={emptyScope}
      onRemoveBookDetails={onRemoveBookDetails}
      ownerManagement={ownerManagement}
      scope={scope}
      visibility={visibility}
    />
  );
}

function FlatRelationshipList({
  banner,
  emptyScope,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  onRemoveBookDetails,
  ownerManagement,
  scope,
  visibility = "visible",
}: FlatRelationshipListProps) {
  const t = useTranslations("relationships");
  const resultsStartRef = useRef<HTMLElement>(null);
  const query = useRelationshipListQuery(scope);
  const { searchInputRef, ...reset } = useRelationshipListReset(query);
  const list = useRelationshipList({ criteria: query.criteria, scope });

  const listResult = list.data;
  const items = listResult?.items ?? [];
  const noResultsReason = toRelationshipNoResultsReason(query.state);
  const state = resolveContentState({
    base: "unknown",
    criteria: {
      hasFilters: query.hasActiveCriteria && noResultsReason !== "search",
      hasSearch: noResultsReason !== "filters",
    },
    loadedCount: listResult === undefined ? undefined : items.length,
    pageCount: listResult?.pageCount,
    request: toContentRequest(list),
    visibility,
  });
  const isScopeEmpty = state.base.kind === "empty" && !query.hasActiveCriteria;
  const isDecidingScope = isScopeEmpty && emptyScope?.kind === "loading";
  const chrome = collectionChrome({
    baseTotal: isScopeEmpty && !isDecidingScope ? 0 : undefined,
    hasQuery: query.hasActiveCriteria,
    initialError: state.base.kind === "error",
  });
  const isBannerShown =
    state.base.kind === "ready" || (state.base.kind === "empty" && !isScopeEmpty);
  const isCurrentResults =
    state.base.kind === "ready" && state.activity.update !== "updating-criteria";
  const actions = { onDelete, onEdit, onRemoveBookDetails };
  const listRefetchError: Nullable<RefetchErrorState> = state.activity.refetchFailed
    ? { isRetrying: state.activity.update === "refreshing", onRetry: () => void list.refetch() }
    : null;

  const captureScrollPosition = useRelationshipScrollRestoration({
    containerRef: resultsStartRef,
    isFetching: list.isFetching,
    isResultsRendered: isCurrentResults,
    renderedCount: items.length,
    scrollScope: toRelationshipScrollScope({
      criteria: query.criteria,
      scopeKey: toRelationshipScopeKey(scope),
    }),
  });

  function openDetails(relationshipId: string) {
    captureScrollPosition();
    onOpen(relationshipId);
  }

  function loadMore() {
    if (state.activity.canLoadMore) void list.fetchNextPage();
  }

  return (
    <RelationshipResultsSection ref={resultsStartRef}>
      <DetailSectionHeader
        actions={
          ownerManagement === undefined && (isScopeEmpty || onCreate === undefined) ? null : (
            <>
              {ownerManagement === undefined ? null : (
                <Button
                  className="max-sm:min-h-11"
                  id={ownerManagement.manageButtonId}
                  onClick={ownerManagement.onManage}
                  size="card"
                  type="button"
                  variant="outline"
                >
                  <UiIcon name="settings" size={16} />
                  {t("owner.manage")}
                </Button>
              )}
              {isScopeEmpty || onCreate === undefined ? null : (
                <Button onClick={onCreate} size="card" type="button">
                  <UiIcon name="plus" size={16} />
                  {t("toolbar.create")}
                </Button>
              )}
            </>
          )
        }
        title={t("list.heading")}
      />
      {banner === undefined ? null : (
        <RefetchErrorBanner message={banner.message} state={isBannerShown ? banner.state : null} />
      )}
      {chrome.showTools ? (
        <RelationshipListToolbar
          bookOptions={null}
          onClearCriteria={reset.clearCriteria}
          query={query}
          results={{
            counts: {
              filteredTotal: listResult?.totalCount,
              loadedCount: listResult === undefined ? undefined : items.length,
            },
            status: isDecidingScope ? "loading" : contentResultsStatus(state),
            unit: "relationships",
          }}
          searchInputRef={searchInputRef}
          searchResetKey={reset.searchResetKey}
        />
      ) : null}
      <RefetchErrorBanner state={listRefetchError} />
      <RelationshipListContent
        actions={actions}
        emptyScope={emptyScope}
        hasActiveCriteria={query.hasActiveCriteria}
        items={items}
        noResultsReset={reset.noResultsReset}
        onCreate={onCreate}
        onLoadMore={loadMore}
        onOpen={openDetails}
        onRetry={() => void list.refetch()}
        scope={scope}
        state={state}
      />
    </RelationshipResultsSection>
  );
}
