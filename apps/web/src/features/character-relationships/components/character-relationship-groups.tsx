"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { useTranslations } from "next-intl";
import { Fragment, useRef } from "react";

import type { EmptyReason } from "@/lib/content-state";

import { useRetryFocus } from "@/hooks/use-retry-focus";
import { contentResultsStatus } from "@/lib/collection-results";
import { countEvidence, resolveContentState, toContentRequest } from "@/lib/content-state";

import type { RelationshipActions, RelationshipBookOption } from "../model/relationship-adapter";
import type { RelationshipOwnerManagement } from "../model/relationship-owner";
import type { CharacterRelationshipScope } from "../model/relationship-scope";

import { useRelationshipGroups } from "../api/use-relationship-groups";
import { toVisibleRelationshipCategories } from "../model/relationship-category-counts";
import {
  countRelationshipAdvancedFilters,
  toRelationshipSearch,
} from "../model/relationship-list-query";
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
import { RelationshipListToolbar } from "./relationship-list-toolbar";
import { RelationshipOwnerList } from "./relationship-owner-list";
import { RelationshipResultsSection } from "./relationship-results-section";

type CharacterRelationshipGroupsProps = RelationshipActions & {
  bookOptions: readonly RelationshipBookOption[];
  characterTotal?: Nullable<number>;
  contextControl: ReactNode;
  onCreate?: () => void;
  onOpen: (relationshipId: string) => void;
  onShowAllBooks?: () => void;
  ownerManagement?: RelationshipOwnerManagement;
  scope: CharacterRelationshipScope;
  unfilteredTotal: Nullable<number>;
};

export function CharacterRelationshipGroups({
  ownerManagement,
  ...props
}: CharacterRelationshipGroupsProps) {
  if (ownerManagement?.isActive === true) {
    return (
      <RelationshipOwnerList
        actions={{ onDelete: props.onDelete, onEdit: props.onEdit }}
        anchor={ownerManagement.anchor}
        onReturn={ownerManagement.onReturn}
      />
    );
  }
  return <CharacterRelationshipGroupsView {...props} ownerManagement={ownerManagement} />;
}

function CharacterRelationshipGroupsView({
  bookOptions,
  characterTotal = null,
  contextControl,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  onRemoveBookDetails,
  onShowAllBooks,
  ownerManagement,
  scope,
  unfilteredTotal,
}: CharacterRelationshipGroupsProps) {
  const t = useTranslations("relationships.groups");
  const resultsStartRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { addButtonRef, awaitReturnedFocus } = useAddButtonFocusReturn(resultsStartRef);
  const { retryButtonRef, withRetryFocus } = useRetryFocus(headingRef);
  const query = useRelationshipListQuery(scope);
  const { searchInputRef, ...reset } = useRelationshipListReset(query);
  const groupsQuery = useRelationshipGroups({ criteria: query.criteria, scope });
  const emptyTitles = useRelationshipGroupsEmptyTitles(query.state);
  const scopeKey = toRelationshipScopeKey(scope);
  const categoryCounts = useRelationshipCategoryCounts({
    counts: groupsQuery.data?.categoryCounts ?? null,
    criteria: query.criteria,
    scopeKey,
  });

  const groupsResult = groupsQuery.data;
  const groups = groupsResult?.groups ?? [];
  const isBookScope = scope.contextBookId !== null;
  const scopeEvidence = countEvidence(unfilteredTotal ?? undefined);
  const otherBooksEvidence = countEvidence(characterTotal ?? undefined);
  const content = resolveContentState({
    base: isBookScope ? otherBooksEvidence : scopeEvidence,
    context: isBookScope ? scopeEvidence : undefined,
    criteria: {
      hasFilters:
        query.state.relCat.length > 0 || countRelationshipAdvancedFilters(query.state) > 0,
      hasSearch: toRelationshipSearch(query.state.relQ) !== "",
    },
    loadedCount: groupsResult === undefined ? undefined : groups.length,
    pageCount: groupsResult?.pageCount,
    request: toContentRequest(groupsQuery),
  });
  const isScopeEmpty = content.base.kind === "empty" && isScopeEmptyReason(content.base.reason);
  const isKnownEmptyWhileLoading = content.base.kind === "loading" && scopeEvidence === "absent";
  const showsToolbar =
    query.hasActiveCriteria ||
    (!isScopeEmpty && !isKnownEmptyWhileLoading && content.base.kind !== "error");
  const canShowAllBooks =
    isBookScope && otherBooksEvidence === "present" && onShowAllBooks !== undefined;

  const captureScrollPosition = useRelationshipScrollRestoration({
    containerRef: resultsStartRef,
    isFetching: groupsQuery.isFetching,
    isResultsRendered: content.base.kind === "ready",
    renderedCount: groups.length,
    scrollScope: toRelationshipScrollScope({ criteria: query.criteria, scopeKey }),
  });

  function openDetails(relationshipId: string) {
    captureScrollPosition();
    onOpen(relationshipId);
  }

  function create() {
    awaitReturnedFocus();
    onCreate?.();
  }

  function showAllBooks() {
    headingRef.current?.focus({ preventScroll: true });
    onShowAllBooks?.();
  }

  return (
    <RelationshipResultsSection ref={resultsStartRef}>
      <CharacterRelationshipGroupsHeader
        addButtonRef={addButtonRef}
        headingRef={headingRef}
        onCreate={onCreate === undefined ? undefined : create}
        ownerManagement={ownerManagement}
        scopeEmptyTitle={isScopeEmpty ? emptyTitles.emptyScope : null}
      />
      {contextControl}
      <Fragment key={scope.contextBookId ?? "global"}>
        {showsToolbar ? (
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
              counts:
                content.base.kind === "error"
                  ? {}
                  : {
                      filteredTotal: groupsResult?.totalCount,
                      loadedCount: groupsResult === undefined ? undefined : groups.length,
                    },
              relationshipCount: groupsResult?.relationshipCount,
              status: contentResultsStatus(content),
              unit: "characters",
            }}
            searchInputRef={searchInputRef}
            searchResetKey={reset.searchResetKey}
          />
        ) : null}
        <CharacterRelationshipGroupsContent
          actions={{ onDelete, onEdit, onRemoveBookDetails }}
          content={content}
          emptyTitles={emptyTitles}
          groups={groups}
          groupsQuery={groupsQuery}
          noResultsReset={reset.noResultsReset}
          onOpen={openDetails}
          onRetry={withRetryFocus(() => void groupsQuery.refetch())}
          onShowAllBooks={canShowAllBooks ? showAllBooks : null}
          query={query}
          retryButtonRef={retryButtonRef}
          scope={scope}
        />
      </Fragment>
    </RelationshipResultsSection>
  );
}

function isScopeEmptyReason(reason: EmptyReason): boolean {
  return reason === "contextual" || reason === "initial" || reason === "neutral";
}
