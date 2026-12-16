"use client";

import type { Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import {
  type ActiveFilterChip,
  ActiveFilters,
  ActiveFiltersClearAll,
} from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { UiIcon } from "@/components/icons";
import { SelectionModeToggle } from "@/components/selection-mode-toggle";

import type { ListBookSortOption } from "../model/list-book-sort";
import type { ListQuickFilterCounts } from "../model/list-quick-filters";
import type { UseListDetailQueryResult } from "../model/use-list-detail-query";

import { LIST_BOOK_SORT_DEFAULT, LIST_BOOK_SORT_OPTIONS } from "../model/list-book-sort";
import { isListDetailOrderView } from "../model/list-reorder";
import { ListAdvancedFilters } from "./list-advanced-filters";
import { ListQuickFilters } from "./list-quick-filters";

export type ListDetailsResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type ListDetailsToolbarProps = {
  chips: ActiveFilterChip[];
  id: string;
  onClearAll: () => void;
  query: UseListDetailQueryResult;
  quickCounts: ListQuickFilterCounts;
  results: ListDetailsResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  selection: { isSelecting: boolean; onToggle: () => void };
};

const LIST_BOOK_SORT_GROUP = {
  added_asc: "date",
  added_desc: "date",
  author_asc: "author",
  author_desc: "author",
  pages_asc: "pages",
  pages_desc: "pages",
  position: "position",
  rating_asc: "rating",
  rating_desc: "rating",
  status_read_first: "status",
  status_unread_first: "status",
  title_asc: "title",
  title_desc: "title",
} as const satisfies Record<ListBookSortOption, string>;

export function ListDetailsToolbar({
  chips,
  id,
  onClearAll,
  query,
  quickCounts,
  results,
  searchInputRef,
  searchResetKey,
  selection,
}: ListDetailsToolbarProps) {
  const t = useTranslations("lists.details");
  const tFilters = useTranslations("common.filters");
  const needsResultsReset =
    chips.length === 0 && query.hasActiveSearch && query.quickFilter !== "all";

  const sortOptions: CollectionSortOption<ListBookSortOption>[] = LIST_BOOK_SORT_OPTIONS.map(
    (value) => ({
      groupKey: LIST_BOOK_SORT_GROUP[value],
      groupLabel: t(`toolbar.sort.mobile.groups.${LIST_BOOK_SORT_GROUP[value]}`),
      label: t(`toolbar.sort.${value}`),
      mobileLabel: t(`toolbar.sort.mobile.options.${value}`),
      triggerLabel: t(`toolbar.sort.mobile.trigger.${value}`),
      value,
    }),
  );

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-3">
      <CollectionToolbar
        actions={
          <SelectionModeToggle
            enterLabel={t("selection.enter")}
            exitLabel={t("selection.exit")}
            isSelecting={selection.isSelecting}
            onToggle={selection.onToggle}
          />
        }
        activeFilters={<ActiveFilters chips={chips} onClearAll={onClearAll} />}
        filters={<ListAdvancedFilters id={id} setState={query.setState} state={query.state} />}
        quickFilters={
          <QuickFiltersRow>
            <ListQuickFilters
              counts={quickCounts}
              onSelect={query.selectQuickFilter}
              value={query.quickFilter}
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
            hasCriteria={query.hasActiveCriteria}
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
            isCommittable={alwaysCommittable}
            label={t("toolbar.searchLabel")}
            onClear={query.clearSearch}
            onSearch={query.setSearch}
            placeholder={t("toolbar.searchPlaceholder")}
            resetKey={searchResetKey}
            size="collection"
            value={query.state.q}
          />
        }
        sort={
          <ResponsiveSortControl
            defaultValue={LIST_BOOK_SORT_DEFAULT}
            onChange={query.setSort}
            options={sortOptions}
            value={query.state.sort}
          />
        }
        variant="detail"
        view={<CollectionViewSwitch onChange={query.setView} value={query.state.view} />}
      />

      {isListDetailOrderView(query.state) ? null : (
        <div
          className="flex items-start gap-2 rounded-md border border-info/30 bg-info-soft/60 px-3 py-2 text-xs text-info"
          role="status"
        >
          <UiIcon aria-hidden className="mt-px shrink-0" name="info" size={14} />
          <span>{t("reorder.hint")}</span>
        </div>
      )}
    </div>
  );
}

function alwaysCommittable(): boolean {
  return true;
}
