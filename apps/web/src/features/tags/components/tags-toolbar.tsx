"use client";

import type { Nullable, TagQuickCounts, TagSort } from "@app/shared";
import type { RefObject } from "react";

import { TAG_QUICK_FILTER_DEFAULT, TagQuickFilterSchema, TagSortSchema } from "@app/shared";
import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";

import type { UseTagQueryResult } from "../model/use-tag-query";

import { TAGS_QUERY } from "../model/tags-query";
import { TagsActiveChips } from "./tags-active-chips";
import { TagsAdvancedFilters } from "./tags-advanced-filters";

export type TagsResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type TagsToolbarProps = {
  focusFallbackRef: RefObject<Nullable<HTMLElement>>;
  onClearAll: () => void;
  query: UseTagQueryResult;
  quickCounts: { data: TagQuickCounts | undefined; isPending: boolean };
  results: TagsResults;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
};

export function TagsToolbar({
  focusFallbackRef,
  onClearAll,
  query,
  quickCounts,
  results,
  searchInputRef,
  searchResetKey,
}: TagsToolbarProps) {
  const t = useTranslations("tags");
  const tFilters = useTranslations("common.filters");
  const { state } = query;
  const hasChips = state.type.length > 0 || state.color.length > 0;
  const hasUnchippedCriteria =
    !hasChips && query.hasActiveSearch && state.filter !== TAG_QUICK_FILTER_DEFAULT;

  const sortOptions: CollectionSortOption<TagSort>[] = TagSortSchema.options.map((value) => ({
    label: t(`sort.${value}`),
    triggerLabel: t(`sortMobile.trigger.${value}`),
    value,
  }));

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<TagsActiveChips onClearAll={onClearAll} query={query} />}
      filters={
        <TagsAdvancedFilters
          onApply={query.setAdvancedFilters}
          value={{ color: state.color, type: state.type }}
        />
      }
      focusFallbackRef={focusFallbackRef}
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={quickCounts.isPending}
            label={t("toolbar.quickFilterLabel")}
            mode="single"
            onValueChange={(next) => {
              const parsed = TagQuickFilterSchema.safeParse(next);
              if (parsed.success) query.setFilter(parsed.data);
            }}
            options={TagQuickFilterSchema.options.map((option) => ({
              count: quickCounts.data?.[option],
              label: t(`quickFilter.${option}`),
              value: option,
            }))}
            size="sm"
            value={state.filter}
          />
        </QuickFiltersRow>
      }
      results={
        <CollectionResultsStatus
          action={
            hasUnchippedCriteria ? (
              <ActiveFiltersClearAll onClick={clearAllFromResults}>
                {tFilters("clearAll")}
              </ActiveFiltersClearAll>
            ) : undefined
          }
          counts={results.counts}
          hasCriteria={query.hasActiveFilters}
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
          label={t("toolbar.searchTagsLabel")}
          onClear={query.clearSearch}
          onSearch={query.setSearch}
          placeholder={t("toolbar.searchTagsPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={state.q}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={TAGS_QUERY.sort.default}
          onChange={query.setSort}
          options={sortOptions}
          value={state.sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={query.setView} value={state.view} />}
    />
  );
}
