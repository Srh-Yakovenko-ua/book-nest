"use client";

import type { Nullable } from "@app/shared";
import type { ReactNode, RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultsStatusKind } from "@/lib/collection-results";
import type { BooksControllerListSort } from "@/shared/api/generated/model";

import {
  type ActiveFilterChip,
  ActiveFilters,
  ActiveFiltersClearAll,
} from "@/components/catalog/active-filters";
import {
  type CollectionResultCounts,
  CollectionResultsStatus,
} from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { SelectionModeToggle } from "@/components/selection-mode-toggle";

import type { LibraryViewMode } from "../model/library-query";

import { useLibrarySortOptions } from "../hooks/use-library-sort-options";
import { useLibrarySelectionStore } from "../model/selection-store";
import { LibrarySearchInput } from "./library-search-input";

export type LibraryToolbarControls = {
  advancedFilters?: ReactNode;
  filterChips: ActiveFilterChip[];
  onSearch: (value: string) => void;
  onSortChange: (value: BooksControllerListSort) => void;
  onViewChange: (value: LibraryViewMode) => void;
  quickFilters?: ReactNode;
  search: string;
  sort: BooksControllerListSort;
  sortDefault: BooksControllerListSort;
  view: LibraryViewMode;
};

type LibraryArchiveToolbarProps = LibraryToolbarControls & {
  hasActiveFilters: boolean;
  hasActiveSearch: boolean;
  onClearAll: () => void;
  onClearSearch: () => void;
  resultCounts: Nullable<CollectionResultCounts>;
  resultsStatus: CollectionResultsStatusKind;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function LibraryArchiveToolbar({
  advancedFilters,
  filterChips,
  hasActiveFilters,
  hasActiveSearch,
  onClearAll,
  onClearSearch,
  onSearch,
  onSortChange,
  onViewChange,
  quickFilters,
  resultCounts,
  resultsStatus,
  search,
  searchInputRef,
  searchResetKey,
  sort,
  sortDefault,
  view,
}: LibraryArchiveToolbarProps) {
  const t = useTranslations("books.library");
  const tFilters = useTranslations("common.filters");
  const sortOptions = useLibrarySortOptions();
  const selectionMode = useLibrarySelectionStore((state) => state.selectionMode);
  const enterSelection = useLibrarySelectionStore((state) => state.enterSelection);
  const exitSelection = useLibrarySelectionStore((state) => state.exitSelection);
  const hasUnchippedCriteria = filterChips.length === 0 && hasActiveSearch && hasActiveFilters;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      actions={
        <SelectionModeToggle
          enterLabel={t("bulk.enterSelection")}
          exitLabel={t("bulk.exitSelection")}
          isSelecting={selectionMode}
          onToggle={selectionMode ? exitSelection : enterSelection}
        />
      }
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={advancedFilters}
      quickFilters={quickFilters}
      results={
        resultCounts === null ? undefined : (
          <CollectionResultsStatus
            action={
              hasUnchippedCriteria ? (
                <ActiveFiltersClearAll onClick={clearAllFromResults}>
                  {tFilters("clearAll")}
                </ActiveFiltersClearAll>
              ) : undefined
            }
            counts={resultCounts}
            hasCriteria={hasActiveSearch || hasActiveFilters}
            labels={{
              found: (count) => t("results.found", { count }),
              foundPartial: ({ loaded, total }) => t("results.foundPartial", { loaded, total }),
              partial: ({ loaded, total }) => t("results.partial", { loaded, total }),
              total: (count) => t("results.total", { count }),
            }}
            status={resultsStatus}
          />
        )
      }
      search={
        <LibrarySearchInput
          inputRef={searchInputRef}
          onClear={onClearSearch}
          onSearch={onSearch}
          resetKey={searchResetKey}
          value={search}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={sortDefault}
          onChange={onSortChange}
          options={sortOptions}
          value={sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={onViewChange} value={view} />}
    />
  );
}
