"use client";

import type { NoteQuickCounts, Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";
import { useRef } from "react";

import type { CollectionToolbarVariant } from "@/components/catalog/collection-toolbar";

import { ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";

import type { NotesResults } from "../model/notes-results";
import type { UseNotesArchiveQueryResult } from "../model/use-notes-archive-query";

import { isNotesSearchCommittable, NOTES_ARCHIVE } from "../model/notes-archive-query";
import { NotesQuickChips } from "./notes-quick-chips";

export type NotesToolbarVariant = Exclude<CollectionToolbarVariant, "compact">;

type NotesCollectionToolbarProps = {
  activeFilters: ReactNode;
  filters: ReactNode;
  onClearAll: () => void;
  query: UseNotesArchiveQueryResult;
  quickCounts: { counts: NoteQuickCounts | undefined; pending: boolean };
  results: NotesResults;
  search: {
    inputRef?: RefObject<Nullable<HTMLInputElement>>;
    label: string;
    placeholder: string;
    resetKey: number;
  };
  variant: NotesToolbarVariant;
};

export function NotesCollectionToolbar({
  activeFilters,
  filters,
  onClearAll,
  query,
  quickCounts,
  results,
  search,
  variant,
}: NotesCollectionToolbarProps) {
  const t = useTranslations("notes");
  const tFilters = useTranslations("common.filters");
  const ownSearchInputRef = useRef<Nullable<HTMLInputElement>>(null);
  const searchInputRef = search.inputRef ?? ownSearchInputRef;
  const { config, state } = query;
  const needsResultsReset =
    query.activeFilters.length === 0 &&
    query.hasActiveSearch &&
    state.filter !== NOTES_ARCHIVE.filterDefault;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={activeFilters}
      filters={filters}
      quickFilters={
        <QuickFiltersRow>
          <NotesQuickChips
            counts={quickCounts.counts}
            countsPending={quickCounts.pending}
            onChange={query.setFilter}
            value={state.filter}
          />
        </QuickFiltersRow>
      }
      results={
        <CollectionResultsStatus
          action={
            needsResultsReset ? (
              <ActiveFiltersClearAll onClick={clearAllFromResults}>
                {tFilters("clearAll")}
              </ActiveFiltersClearAll>
            ) : undefined
          }
          counts={results.counts}
          hasCriteria={results.hasCriteria}
          labels={{
            found: (count) => t("results.found", { count }),
            foundPartial: ({ loaded, total }) => t("results.foundPartial", { loaded, total }),
            partial: ({ loaded, total }) => t("results.partial", { loaded, total }),
            total: (count) => t("results.total", { count }),
          }}
          status={results.status}
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          isCommittable={(value) => isNotesSearchCommittable(config.searchRule, value)}
          label={search.label}
          onClear={() => query.setSearch("")}
          onSearch={query.setSearch}
          placeholder={search.placeholder}
          resetKey={search.resetKey}
          size="collection"
          value={state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={config.sortDefault}
          onChange={query.setSort}
          options={config.sortOptions.map((value) => ({
            label: t(`archive.sort.${value}`),
            value,
          }))}
          value={state.sort}
        />
      }
      variant={variant}
      view={
        config.hasViewSwitch ? (
          <CollectionViewSwitch onChange={query.setView} value={state.view} />
        ) : undefined
      }
    />
  );
}
