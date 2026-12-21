"use client";

import type { Nullable } from "@app/shared";
import type { UseQueryResult } from "@tanstack/react-query";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import { facetOptionsStatus } from "@/lib/filters/facet-options";

import type { NotesArchiveFacets } from "../api/use-notes-facets";
import type { NotesResults } from "../model/notes-results";
import type { UseNotesArchiveQueryResult } from "../model/use-notes-archive-query";
import type { NotesToolbarVariant } from "./notes-collection-toolbar";

import { useNotesFacetsStableOptions } from "../api/use-notes-facets-stable-options";
import { useNotesFilterDraft } from "../hooks/use-notes-filter-draft";
import { notesAdvancedValues } from "../model/notes-archive-query";
import { NotesActiveFilters } from "./notes-active-filters";
import { NotesAdvancedFilters } from "./notes-advanced-filters";
import { NotesCollectionToolbar } from "./notes-collection-toolbar";
import { NotesHiddenSearchField } from "./notes-hidden-search-field";

type NotesArchiveToolbarProps = {
  draftScopeKey?: string;
  facets: UseQueryResult<NotesArchiveFacets>;
  onClearAll: () => void;
  query: UseNotesArchiveQueryResult;
  results: NotesResults;
  searchInputRef?: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  variant: NotesToolbarVariant;
};

export function NotesArchiveToolbar({
  draftScopeKey,
  facets,
  onClearAll,
  query,
  results,
  searchInputRef,
  searchResetKey,
  variant,
}: NotesArchiveToolbarProps) {
  const t = useTranslations("notes.archive");
  const { config, state } = query;
  const filterDraft = useNotesFilterDraft({
    hiddenSearch: query.hiddenSearch,
    onApply: query.applyAdvanced,
    scopeKey: draftScopeKey,
    values: notesAdvancedValues(state),
  });
  const stableOptions = useNotesFacetsStableOptions(config.scope, query.datasetParams);
  const facetsStatus = facetOptionsStatus(facets);

  function characterLabel(characterId: string): string | undefined {
    return [...(facets.data?.options.character ?? []), ...stableOptions.character].find(
      (option) => option.value === characterId,
    )?.label;
  }

  return (
    <NotesCollectionToolbar
      activeFilters={
        <NotesActiveFilters
          dimensions={config.dimensions}
          entries={query.activeFilters}
          facets={facets.data}
          facetsStatus={facetsStatus}
          onClearAll={onClearAll}
          onRemove={query.removeFilter}
          stableOptions={stableOptions}
        />
      }
      filters={
        <NotesAdvancedFilters
          activeCount={query.activeDimensionCount}
          config={config}
          facets={{
            characterLabel,
            countsKnown: facets.isSuccess && !facets.isPlaceholderData && !filterDraft.isDirty,
            data: facets.data,
            onRetry: () => void facets.refetch(),
            stableOptions,
            status: facetsStatus,
          }}
          filterDraft={filterDraft}
        >
          {query.hiddenSearch === undefined ? null : (
            <NotesHiddenSearchField
              checked={filterDraft.draft.includeHiddenSearch ?? false}
              onCheckedChange={(includeHiddenSearch) =>
                filterDraft.patchDraft({ includeHiddenSearch })
              }
            />
          )}
        </NotesAdvancedFilters>
      }
      onClearAll={onClearAll}
      query={query}
      quickCounts={{ counts: facets.data?.quickCounts, pending: facets.isPending }}
      results={results}
      search={{
        inputRef: searchInputRef,
        label: t(`${config.copy}.searchLabel`),
        placeholder: t(`${config.copy}.searchPlaceholder`),
        resetKey: searchResetKey,
      }}
      variant={variant}
    />
  );
}
