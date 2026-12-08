"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import { ActiveFilters } from "@/components/catalog/active-filters";

import type { RelationshipActions, RelationshipBookOption } from "../model/relationship-adapter";
import type { CharacterRelationshipScope } from "../model/relationship-scope";

import { useRelationshipGroups } from "../api/use-relationship-groups";
import {
  countRelationshipFilterValues,
  toRelationshipAdvancedFilters,
} from "../model/relationship-list-query";
import { isGlobalCharacterScope, toRelationshipScopeKey } from "../model/relationship-scope";
import { toRelationshipScrollScope } from "../model/relationship-scroll-anchor";
import { useRelationshipFilterChips } from "../model/use-relationship-filter-chips";
import { useRelationshipListQuery } from "../model/use-relationship-list-query";
import { useRelationshipScrollRestoration } from "../model/use-relationship-scroll-restoration";
import { CharacterRelationshipGroupsContent } from "./character-relationship-groups-content";
import { CharacterRelationshipGroupsHeader } from "./character-relationship-groups-header";
import { toRelationshipListView } from "./relationship-list-content";
import { RelationshipListToolbar } from "./relationship-list-toolbar";
import { RelationshipResultsSection } from "./relationship-results-section";

type CharacterRelationshipGroupsProps = RelationshipActions & {
  bookOptions: readonly RelationshipBookOption[];
  onCreate?: () => void;
  onOpen: (relationshipId: string) => void;
  scope: CharacterRelationshipScope;
};

export function CharacterRelationshipGroups({
  bookOptions,
  onCreate,
  onDelete,
  onEdit,
  onOpen,
  scope,
}: CharacterRelationshipGroupsProps) {
  const t = useTranslations("relationships.groups");
  const resultsStartRef = useRef<HTMLElement>(null);
  const query = useRelationshipListQuery(scope);
  const groupsQuery = useRelationshipGroups({ criteria: query.criteria, scope });
  const filterBookOptions = isGlobalCharacterScope(scope) ? bookOptions : null;
  const chips = useRelationshipFilterChips({ bookOptions: filterBookOptions, query });

  const groups = groupsQuery.data?.groups ?? [];
  const view = toRelationshipListView({
    hasActiveCriteria: query.hasActiveCriteria,
    list: groupsQuery,
    resultCount: groups.length,
  });

  const captureScrollPosition = useRelationshipScrollRestoration({
    containerRef: resultsStartRef,
    isFetching: groupsQuery.isFetching,
    isResultsRendered: view === "results",
    renderedCount: groups.length,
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
      <CharacterRelationshipGroupsHeader
        bookOptions={bookOptions}
        onCreate={onCreate}
        relationshipCount={groupsQuery.data?.relationshipCount ?? 0}
        scope={scope}
        totalCount={groupsQuery.data?.totalCount ?? groups.length}
        view={view}
      />
      {view === "emptyScope" ? null : (
        <RelationshipListToolbar
          activeFilterCount={countRelationshipFilterValues(
            toRelationshipAdvancedFilters(query.state),
          )}
          allCategoriesLabel={t("allCategories")}
          bookOptions={filterBookOptions}
          footer={<ActiveFilters chips={chips} onClearAll={query.clearCriteria} />}
          query={query}
        />
      )}
      <CharacterRelationshipGroupsContent
        actions={{ onDelete, onEdit }}
        groups={groups}
        groupsQuery={groupsQuery}
        onClearCriteria={query.clearCriteria}
        onCreate={onCreate}
        onOpen={openDetails}
        scope={scope}
        showsActiveStatus={query.state.relStatus.includes("active")}
        view={view}
      />
    </RelationshipResultsSection>
  );
}
