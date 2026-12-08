"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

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

type FlatRelationshipListProps = Omit<RelationshipListProps, "bookOptions" | "scope"> & {
  containerRef: RefObject<Nullable<HTMLElement>>;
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
  const resultsStartRef = useRef<HTMLElement>(null);
  const listProps = { onCreate, onDelete, onEdit, onOpen };

  return (
    <section
      className="flex scroll-mt-[calc(var(--shell-header-height)+1rem)] flex-col gap-4"
      ref={resultsStartRef}
    >
      {scope.kind === "character" ? (
        <CharacterRelationshipGroups
          {...listProps}
          bookOptions={bookOptions ?? []}
          containerRef={resultsStartRef}
          scope={scope}
        />
      ) : (
        <FlatRelationshipList {...listProps} containerRef={resultsStartRef} scope={scope} />
      )}
    </section>
  );
}

function FlatRelationshipList({
  containerRef,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  scope,
}: FlatRelationshipListProps) {
  const t = useTranslations("relationships.list");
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
    containerRef,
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
    <>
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
    </>
  );
}
