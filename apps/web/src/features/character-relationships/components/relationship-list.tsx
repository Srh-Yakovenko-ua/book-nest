"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { RelationshipAction, RelationshipBookOption } from "../model/relationship-adapter";
import type { BookOrSeriesRelationshipScope, RelationshipScope } from "../model/relationship-scope";

import { useRelationshipList } from "../api/use-relationship-list";
import { toRelationshipScopeKey } from "../model/relationship-scope";
import { toRelationshipScrollScope } from "../model/relationship-scroll-anchor";
import { useRelationshipListQuery } from "../model/use-relationship-list-query";
import { useRelationshipScrollRestoration } from "../model/use-relationship-scroll-restoration";
import { CharacterRelationshipGroups } from "./character-relationship-groups";
import { RelationshipListContent, toRelationshipListView } from "./relationship-list-content";
import { RelationshipListToolbar } from "./relationship-list-toolbar";
import { RelationshipResultsSection } from "./relationship-results-section";

type FlatRelationshipListProps = Omit<RelationshipListProps, "bookOptions" | "scope"> & {
  scope: BookOrSeriesRelationshipScope;
};

type RelationshipListProps = {
  bookOptions?: readonly RelationshipBookOption[];
  onCreate?: () => void;
  onDelete?: RelationshipAction;
  onEdit?: RelationshipAction;
  onOpen: RelationshipAction;
  scope: RelationshipScope;
};

export function RelationshipList({
  bookOptions,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  scope,
}: RelationshipListProps) {
  const listProps = { onCreate, onDelete, onEdit, onOpen };

  if (scope.kind === "character") {
    return (
      <CharacterRelationshipGroups {...listProps} bookOptions={bookOptions ?? []} scope={scope} />
    );
  }
  return <FlatRelationshipList {...listProps} scope={scope} />;
}

function FlatRelationshipList({
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  scope,
}: FlatRelationshipListProps) {
  const t = useTranslations("relationships.list");
  const resultsStartRef = useRef<HTMLElement>(null);
  const query = useRelationshipListQuery(scope);
  const list = useRelationshipList({ criteria: query.criteria, scope });

  const items = list.data?.items ?? [];
  const totalCount = list.data?.totalCount ?? items.length;
  const view = toRelationshipListView({
    hasActiveCriteria: query.hasActiveCriteria,
    list,
    resultCount: items.length,
  });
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

  return (
    <RelationshipResultsSection ref={resultsStartRef}>
      <h2 className="sr-only">{t("heading")}</h2>
      {view === "emptyScope" ? null : (
        <RelationshipListToolbar bookOptions={null} onCreate={onCreate} query={query} />
      )}
      <RelationshipListContent
        actions={actions}
        items={items}
        list={list}
        onClearCriteria={query.clearAll}
        onCreate={onCreate}
        onOpen={openDetails}
        scope={scope}
        totalCount={totalCount}
        view={view}
      />
    </RelationshipResultsSection>
  );
}
