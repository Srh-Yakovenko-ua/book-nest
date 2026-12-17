"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import type { CollectionResultCounts } from "@/components/catalog/collection-results-status";
import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";
import type { CollectionResultsStatusKind } from "@/lib/collection-results";

import { CollectionResultsStatus } from "@/components/catalog/collection-results-status";
import { CollectionToolbar } from "@/components/catalog/collection-toolbar";
import { CollectionViewSwitch } from "@/components/catalog/collection-view-switch";
import { QuickFiltersRow } from "@/components/catalog/quick-filters-row";
import { ResponsiveSortControl } from "@/components/catalog/responsive-sort-control";
import { ChipGroup } from "@/components/ui/chip-group";

import type { GoalsQueryState, GoalsSort, GoalsStatus, GoalsViewMode } from "../model/goals-query";

import { GOALS_QUERY } from "../model/goals-query";

const ALL_STATUSES_CHIP = "all";

export type GoalsResults = {
  counts: CollectionResultCounts;
  status: CollectionResultsStatusKind;
};

type GoalsToolbarProps = {
  onSortChange: (value: GoalsSort) => void;
  onStatusChange: (value: Nullable<GoalsStatus>) => void;
  onViewChange: (value: GoalsViewMode) => void;
  results: GoalsResults;
  state: GoalsQueryState;
};

export function GoalsToolbar({
  onSortChange,
  onStatusChange,
  onViewChange,
  results,
  state,
}: GoalsToolbarProps) {
  const t = useTranslations("goals.catalog");
  const tContentState = useTranslations("common.contentState");
  const isTotalKnown = results.counts.filteredTotal !== undefined;

  const statusOptions = [
    { label: t("filters.all"), value: ALL_STATUSES_CHIP },
    ...GOALS_QUERY.statusOptions.map((status) => ({
      label: t(`filters.${status}`),
      value: status,
    })),
  ];

  const sortOptions: CollectionSortOption<GoalsSort>[] = GOALS_QUERY.sortOptions.map((value) => ({
    label: t(`sort.${value}`),
    triggerLabel: t(`sort.trigger.${value}`),
    value,
  }));

  return (
    <CollectionToolbar
      quickFilters={
        <QuickFiltersRow>
          <ChipGroup
            label={t("filters.label")}
            mode="single"
            onValueChange={(next) =>
              onStatusChange(GOALS_QUERY.statusOptions.find((status) => status === next) ?? null)
            }
            options={statusOptions}
            size="sm"
            value={state.status ?? ALL_STATUSES_CHIP}
          />
        </QuickFiltersRow>
      }
      results={
        <CollectionResultsStatus
          counts={results.counts}
          hasCriteria={state.status !== null}
          labels={{
            found: (count) => t("results.found", { count }),
            foundPartial: ({ loaded, total }) => t("results.foundPartial", { loaded, total }),
            partial: ({ loaded, total }) => t("results.partial", { loaded, total }),
            total: (count) =>
              isTotalKnown ? t("results.total", { count }) : tContentState("shown", { count }),
          }}
          status={results.status}
        />
      }
      sort={
        <ResponsiveSortControl
          defaultValue={GOALS_QUERY.sortDefault}
          label={t("sort.label")}
          onChange={onSortChange}
          options={sortOptions}
          value={state.sort}
        />
      }
      variant="full"
      view={<CollectionViewSwitch onChange={onViewChange} value={state.view} />}
    />
  );
}
