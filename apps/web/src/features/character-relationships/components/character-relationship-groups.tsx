"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { Fragment, useRef } from "react";

import { collectionResultsStatus } from "@/lib/collection-results";

import type { RelationshipActions, RelationshipBookOption } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";

import { useRelationshipGroups } from "../api/use-relationship-groups";
import { toVisibleRelationshipCategories } from "../model/relationship-category-counts";
import { toRelationshipScopeKey } from "../model/relationship-scope";
import { toRelationshipScrollScope } from "../model/relationship-scroll-anchor";
import { useAddButtonFocusReturn } from "../model/use-add-button-focus-return";
import { useRelationshipCategoryCounts } from "../model/use-relationship-category-counts";
import { useRelationshipGroupsEmptyTitles } from "../model/use-relationship-groups-empty-titles";
import { useRelationshipListQuery } from "../model/use-relationship-list-query";
import { useRelationshipListReset } from "../model/use-relationship-list-reset";
import { useRelationshipScrollRestoration } from "../model/use-relationship-scroll-restoration";
import { CharacterRelationshipGroupsContent } from "./character-relationship-groups-content";
import { CharacterRelationshipGroupsHeader } from "./character-relationship-groups-header";
import { toRelationshipListView } from "./relationship-list-content";
import { RelationshipListToolbar } from "./relationship-list-toolbar";
import { RelationshipResultsSection } from "./relationship-results-section";

type CharacterRelationshipGroupsProps = RelationshipActions & {
  bookOptions: readonly RelationshipBookOption[];
  contextControl: ReactNode;
  onCreate?: () => void;
  onOpen: (relationshipId: string) => void;
  scope: CharacterRelationshipScope;
  unfilteredTotal: Nullable<number>;
};

export function CharacterRelationshipGroups({
  bookOptions,
  contextControl,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  scope,
  unfilteredTotal,
}: CharacterRelationshipGroupsProps) {
  const t = useTranslations("relationships.groups");
  const resultsStartRef = useRef<HTMLElement>(null);
  const { addButtonRef, awaitReturnedFocus } = useAddButtonFocusReturn(resultsStartRef);
  const query = useRelationshipListQuery(scope);
  const { searchInputRef, ...reset } = useRelationshipListReset(query);
  const groupsQuery = useRelationshipGroups({ criteria: query.criteria, scope });
  const emptyTitles = useRelationshipGroupsEmptyTitles({ scope, state: query.state });
  const scopeKey = toRelationshipScopeKey(scope);
  const categoryCounts = useRelationshipCategoryCounts({
    counts: groupsQuery.data?.categoryCounts ?? null,
    criteria: query.criteria,
    scopeKey,
  });

  const groupsResult = groupsQuery.data;
  const groups = groupsResult?.groups ?? [];
  const view = toRelationshipListView({
    hasActiveCriteria: query.hasActiveCriteria && unfilteredTotal !== 0,
    list: {
      isLoadingError: groupsQuery.isError && groups.length === 0,
      isPending: groupsQuery.isPending && (unfilteredTotal !== 0 || query.hasActiveCriteria),
    },
    resultCount: groups.length,
  });

  const captureScrollPosition = useRelationshipScrollRestoration({
    containerRef: resultsStartRef,
    isFetching: groupsQuery.isFetching,
    isResultsRendered: view === "results",
    renderedCount: groups.length,
    scrollScope: toRelationshipScrollScope({ criteria: query.criteria, scopeKey }),
  });

  function openDetails(relationshipId: string) {
    captureScrollPosition();
    onOpen(relationshipId);
  }

  function createFirst() {
    awaitReturnedFocus();
    onCreate?.();
  }

  return (
    <RelationshipResultsSection ref={resultsStartRef}>
      <CharacterRelationshipGroupsHeader
        addButtonRef={addButtonRef}
        emptyTitles={emptyTitles}
        onCreate={onCreate}
        view={view}
      />
      {contextControl}
      <Fragment key={scope.contextBookId ?? "global"}>
        {view === "emptyScope" ? null : (
          <RelationshipListToolbar
            bookOptions={bookOptions}
            categoryChips={{
              allLabel: t("allCategories"),
              counts: categoryCounts.counts,
              visibleCategories: toVisibleRelationshipCategories({
                selected: query.state.relCat,
                visibilityBasis: categoryCounts.visibilityBasis,
              }),
            }}
            onClearCriteria={reset.clearCriteria}
            query={query}
            results={{
              counts: {
                filteredTotal: groupsResult?.totalCount,
                loadedCount: groupsResult === undefined ? undefined : groups.length,
              },
              relationshipCount: groupsResult?.relationshipCount,
              status: collectionResultsStatus(groupsQuery),
              unit: "characters",
            }}
            searchInputRef={searchInputRef}
            searchResetKey={reset.searchResetKey}
          />
        )}
        <CharacterRelationshipGroupsContent
          actions={{ onDelete, onEdit }}
          addButtonRef={addButtonRef}
          emptyTitles={emptyTitles}
          groups={groups}
          groupsQuery={groupsQuery}
          noResultsReset={reset.noResultsReset}
          onCreate={onCreate === undefined ? undefined : createFirst}
          onOpen={openDetails}
          query={query}
          scope={scope}
          view={view}
        />
      </Fragment>
    </RelationshipResultsSection>
  );
}
