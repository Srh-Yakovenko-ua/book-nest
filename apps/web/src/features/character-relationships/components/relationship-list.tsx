"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { RefetchErrorState } from "@/components/refetch-error-banner";

import { DetailSectionHeader } from "@/components/detail-section-header";
import { UiIcon } from "@/components/icons";
import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Button } from "@/components/ui/button";
import { collectionResultsStatus } from "@/lib/collection-results";

import type { RelationshipAction, RelationshipBookOption } from "../model/relationship-adapter";
import type { BookOrSeriesRelationshipScope, RelationshipScope } from "../model/relationship-scope";
import type { RelationshipEmptyScope } from "./relationship-list-content";

import { useRelationshipList } from "../api/use-relationship-list";
import { toRelationshipScopeKey } from "../model/relationship-scope";
import { toRelationshipScrollScope } from "../model/relationship-scroll-anchor";
import { useRelationshipListQuery } from "../model/use-relationship-list-query";
import { useRelationshipListReset } from "../model/use-relationship-list-reset";
import { useRelationshipScrollRestoration } from "../model/use-relationship-scroll-restoration";
import { CharacterRelationshipGroups } from "./character-relationship-groups";
import {
  RelationshipListContent,
  toEmptyScopeView,
  toRelationshipListView,
} from "./relationship-list-content";
import { RelationshipListToolbar } from "./relationship-list-toolbar";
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
  onEdit?: RelationshipAction;
  onOpen: RelationshipAction;
  scope: RelationshipScope;
  unfilteredTotal?: Nullable<number>;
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
  scope,
  unfilteredTotal = null,
}: RelationshipListProps) {
  const listProps = { onCreate, onDelete, onEdit, onOpen };

  if (scope.kind === "character") {
    return (
      <CharacterRelationshipGroups
        {...listProps}
        bookOptions={bookOptions ?? []}
        contextControl={contextControl}
        scope={scope}
        unfilteredTotal={unfilteredTotal}
      />
    );
  }
  return (
    <FlatRelationshipList {...listProps} banner={banner} emptyScope={emptyScope} scope={scope} />
  );
}

function FlatRelationshipList({
  banner,
  emptyScope,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  scope,
}: FlatRelationshipListProps) {
  const t = useTranslations("relationships");
  const resultsStartRef = useRef<HTMLElement>(null);
  const query = useRelationshipListQuery(scope);
  const { searchInputRef, ...reset } = useRelationshipListReset(query);
  const list = useRelationshipList({ criteria: query.criteria, scope });

  const listResult = list.data;
  const items = listResult?.items ?? [];
  const listView = toRelationshipListView({
    hasActiveCriteria: query.hasActiveCriteria,
    list,
    resultCount: items.length,
  });
  const isEmptyScope = listView === "emptyScope";
  const view = isEmptyScope ? toEmptyScopeView(emptyScope) : listView;
  const isBannerShown = view === "results" || view === "noResults";
  const isToolbarShown = !isEmptyScope || view === "loading";
  const actions = { onDelete, onEdit };

  const captureScrollPosition = useRelationshipScrollRestoration({
    containerRef: resultsStartRef,
    isFetching: list.isFetching,
    isResultsRendered: view === "results",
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

  function retry() {
    if (isEmptyScope && emptyScope?.kind === "error") {
      emptyScope.onRetry();
      return;
    }
    void list.refetch();
  }

  return (
    <RelationshipResultsSection ref={resultsStartRef}>
      <DetailSectionHeader
        actions={
          view === "emptyScope" || onCreate === undefined ? null : (
            <Button onClick={onCreate} type="button">
              <UiIcon name="plus" size={16} />
              {t("toolbar.create")}
            </Button>
          )
        }
        title={t("list.heading")}
      />
      {banner === undefined ? null : (
        <RefetchErrorBanner message={banner.message} state={isBannerShown ? banner.state : null} />
      )}
      {isToolbarShown ? (
        <RelationshipListToolbar
          bookOptions={null}
          onClearCriteria={reset.clearCriteria}
          query={query}
          results={{
            counts: {
              filteredTotal: listResult?.totalCount,
              loadedCount: listResult === undefined ? undefined : items.length,
            },
            status: view === "loading" ? "loading" : collectionResultsStatus(list),
            unit: "relationships",
          }}
          searchInputRef={searchInputRef}
          searchResetKey={reset.searchResetKey}
        />
      ) : null}
      <RelationshipListContent
        actions={actions}
        emptyScope={emptyScope}
        items={items}
        list={list}
        noResultsReset={reset.noResultsReset}
        onCreate={onCreate}
        onOpen={openDetails}
        onRetry={retry}
        scope={scope}
        view={view}
      />
    </RelationshipResultsSection>
  );
}
