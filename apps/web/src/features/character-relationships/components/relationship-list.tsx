"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { RelationshipAction, RelationshipBookOption } from "../model/relationship-adapter";
import type { RelationshipScope } from "../model/relationship-scope";

import { useRelationshipList } from "../api/use-relationship-list";
import { isGlobalCharacterScope, toRelationshipScopeKey } from "../model/relationship-scope";
import { toRelationshipScrollScope } from "../model/relationship-scroll-anchor";
import { useRelationshipListQuery } from "../model/use-relationship-list-query";
import { useRelationshipScrollRestoration } from "../model/use-relationship-scroll-restoration";
import { RelationshipListContent, toRelationshipListView } from "./relationship-list-content";
import { RelationshipListToolbar } from "./relationship-list-toolbar";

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
  const t = useTranslations("relationships.list");
  const query = useRelationshipListQuery(scope);
  const list = useRelationshipList({ criteria: query.criteria, scope });
  const resultsStartRef = useRef<HTMLDivElement>(null);

  const items = list.data?.items ?? [];
  const totalCount = list.data?.totalCount ?? items.length;
  const view = toRelationshipListView({
    hasActiveCriteria: query.hasActiveCriteria,
    items,
    list,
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
    <section
      className="flex scroll-mt-[calc(var(--shell-header-height)+1rem)] flex-col gap-4"
      ref={resultsStartRef}
    >
      <h2 className="sr-only">{t("heading")}</h2>
      {view === "emptyScope" ? null : (
        <RelationshipListToolbar
          bookOptions={isGlobalCharacterScope(scope) ? (bookOptions ?? null) : null}
          onCreate={onCreate}
          query={query}
        />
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
    </section>
  );
}
