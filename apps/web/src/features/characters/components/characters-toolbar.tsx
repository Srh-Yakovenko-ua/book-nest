"use client";

import type { BookCharacterSummaryView, Nullable } from "@app/shared";
import type { RefObject } from "react";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { ActiveFilters, ActiveFiltersClearAll } from "@/components/catalog/active-filters";
import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { ChipGroup } from "@/components/ui/chip-group";

import type { CharactersRosterFilter } from "../model/characters-roster-query";
import type { UseCharactersRosterQueryResult } from "../model/use-characters-roster-query";

import {
  CHARACTERS_ROSTER_FILTER_DEFAULT,
  CHARACTERS_ROSTER_FILTERS,
  CHARACTERS_ROSTER_SORT_DEFAULT,
  CHARACTERS_ROSTER_SORTS,
} from "../model/characters-roster-query";
import { useCharactersRosterFilterChips } from "../model/use-characters-roster-filter-chips";
import { CharactersRosterFilters } from "./characters-roster-filters";

type CharactersToolbarProps = {
  onClearAll: () => void;
  results: { counts: CollectionResultCounts; status: CollectionResultsStatusKind };
  roster: UseCharactersRosterQueryResult;
  searchInputRef: RefObject<Nullable<HTMLInputElement>>;
  searchResetKey: number;
  summary: BookCharacterSummaryView | undefined;
  summaryPending: boolean;
};

export function CharactersToolbar({
  onClearAll,
  results,
  roster,
  searchInputRef,
  searchResetKey,
  summary,
  summaryPending,
}: CharactersToolbarProps) {
  const t = useTranslations("characters.toolbar");
  const tSort = useTranslations("characters.sort");
  const tResults = useTranslations("characters.results");
  const tFilters = useTranslations("common.filters");
  const filterChips = useCharactersRosterFilterChips({
    onImportanceChange: roster.setImportance,
    state: roster.state,
  });
  const quickCounts =
    summary === undefined
      ? undefined
      : ({
          all: summary.totalVisibleCharacters,
          favorites: summary.favoritesCount,
          pov: summary.povCount,
        } satisfies Record<CharactersRosterFilter, number>);
  const needsResultsReset =
    filterChips.length === 0 &&
    roster.hasActiveSearch &&
    roster.state.characterFilter !== CHARACTERS_ROSTER_FILTER_DEFAULT;

  function clearAllFromResults() {
    onClearAll();
    searchInputRef.current?.focus();
  }

  return (
    <CollectionToolbar
      activeFilters={<ActiveFilters chips={filterChips} onClearAll={onClearAll} />}
      filters={
        <CharactersRosterFilters
          roster={roster}
          summary={summary}
          summaryPending={summaryPending}
        />
      }
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            countsPending={summaryPending}
            label={t("quickLabel")}
            mode="single"
            onValueChange={(next) => {
              const match = CHARACTERS_ROSTER_FILTERS.find((option) => option === next);
              if (match !== undefined) roster.setFilter(match);
            }}
            options={CHARACTERS_ROSTER_FILTERS.map((option) => ({
              count: quickCounts?.[option],
              label: t(`quick.${option}`),
              value: option,
            }))}
            size="sm"
            value={roster.state.characterFilter}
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
          hasCriteria={roster.hasActiveCriteria}
          labels={{
            found: (count) => tResults("found", { count }),
            foundPartial: ({ loaded, total }) => tResults("foundPartial", { loaded, total }),
            partial: ({ loaded, total }) => tResults("partial", { loaded, total }),
            total: (count) => tResults("total", { count }),
          }}
          status={results.status}
        />
      }
      search={
        <DebouncedSearchInput
          inputRef={searchInputRef}
          label={t("searchLabel")}
          onClear={() => roster.setSearch("")}
          onSearch={roster.setSearch}
          placeholder={t("searchPlaceholder")}
          resetKey={searchResetKey}
          size="collection"
          value={roster.state.characterSearch}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={CHARACTERS_ROSTER_SORT_DEFAULT}
          onChange={roster.setSort}
          options={CHARACTERS_ROSTER_SORTS.map((value) => ({
            label: tSort(value),
            triggerLabel: t(`sortMobile.trigger.${value}`),
            value,
          }))}
          value={roster.state.characterSort}
        />
      }
      variant="detail"
    />
  );
}
