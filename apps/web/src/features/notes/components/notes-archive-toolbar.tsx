"use client";

import type { Nullable } from "@app/shared";

import { LayoutGrid, List } from "lucide-react";
import { useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";

import { DebouncedSearchInput } from "@/components/debounced-search-input";
import { MobileSortSheet } from "@/components/ui/mobile-sort-sheet";
import { Segmented } from "@/components/ui/segmented";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

import type { NotesArchiveFacets } from "../api/use-notes-facets";
import type { UseNotesArchiveQueryResult } from "../model/use-notes-archive-query";

import {
  isNotesSearchCommittable,
  NOTES_ARCHIVE,
  notesAdvancedValues,
} from "../model/notes-archive-query";
import { NotesActiveFilters } from "./notes-active-filters";
import { NotesAdvancedFilters } from "./notes-advanced-filters";
import { NotesQuickChips } from "./notes-quick-chips";

type NotesArchiveToolbarProps = {
  counter: Nullable<string>;
  externalChips?: readonly ActiveFilterChip[];
  facets: NotesArchiveFacets | undefined;
  facetsPending: boolean;
  query: UseNotesArchiveQueryResult;
};

export function NotesArchiveToolbar({
  counter,
  externalChips = [],
  facets,
  facetsPending,
  query,
}: NotesArchiveToolbarProps) {
  const t = useTranslations("notes.archive");
  const tCommon = useTranslations("common");
  const { config, state } = query;

  function removeExternalChips() {
    for (const chip of externalChips) chip.onRemove();
  }

  function clearAll() {
    query.clearAll();
    removeExternalChips();
  }

  return (
    <div className="@container flex flex-col gap-3">
      <div className="flex flex-col gap-3 @4xl:flex-row @4xl:items-center">
        <div className="min-w-0 @4xl:flex-1">
          <DebouncedSearchInput
            clearLabel={t("toolbar.searchClear")}
            isCommittable={(value) => isNotesSearchCommittable(config.searchRule, value)}
            label={t(`${config.copy}.searchLabel`)}
            onClear={() => query.setSearch("")}
            onSearch={query.setSearch}
            placeholder={t(`${config.copy}.searchPlaceholder`)}
            value={state.q}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
          <MobileSortSheet
            className="max-w-[9.5rem] sm:hidden"
            closeLabel={t("sortMobile.close")}
            description={t("sortMobile.description")}
            groups={[
              {
                key: "sort",
                options: config.sortOptions.map((value) => ({
                  label: t(`sort.${value}`),
                  value,
                })),
              },
            ]}
            id={`notes-${config.scope}-sort`}
            label={t("toolbar.sortLabel")}
            onChange={query.setSort}
            title={t("sortMobile.title")}
            triggerLabel={t(`sortMobile.trigger.${state.sort}`)}
            value={state.sort}
          />

          <div className="hidden w-56 sm:block @4xl:w-64">
            <Select onValueChange={query.setSort} value={state.sort}>
              <SelectTrigger
                aria-label={t("toolbar.sortLabel")}
                className="w-full data-[size=default]:h-10"
                clearLabel={tCommon("clear")}
                isClearable={state.sort !== config.sortDefault}
                onClear={() => query.setSort(config.sortDefault)}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {config.sortOptions.map((option) => (
                  <SelectItem key={option} value={option}>
                    {t(`sort.${option}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <NotesAdvancedFilters
            activeCount={query.activeDimensionCount}
            config={config}
            facets={facets}
            onApply={query.applyAdvanced}
            onReset={removeExternalChips}
            values={notesAdvancedValues(state)}
          />

          {config.hasViewSwitch ? (
            <Segmented
              className="ml-auto"
              label={t("view.label")}
              onValueChange={(next) => query.setView(next === "list" ? "list" : "grid")}
              options={[
                {
                  icon: <LayoutGrid />,
                  label: <span className="max-sm:sr-only">{t("view.grid")}</span>,
                  value: "grid",
                },
                {
                  icon: <List />,
                  label: <span className="max-sm:sr-only">{t("view.list")}</span>,
                  value: "list",
                },
              ]}
              size="toolbar"
              value={state.view}
            />
          ) : null}
        </div>
      </div>

      <NotesQuickChips
        counts={facets?.quickCounts}
        countsPending={facetsPending}
        onChange={query.setFilter}
        value={state.filter}
      />

      <NotesActiveFilters
        entries={query.activeFilters}
        externalChips={externalChips}
        facets={facets}
        onClearAll={clearAll}
        onRemove={query.removeFilter}
      />

      {counter === null ? null : (
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {counter}
        </p>
      )}
    </div>
  );
}

export function NotesArchiveToolbarSkeleton({ hasViewSwitch }: { hasViewSwitch: boolean }) {
  return (
    <div aria-busy className="@container flex flex-col gap-3">
      <div className="flex flex-col gap-3 @4xl:flex-row @4xl:items-center">
        <Skeleton className="h-10 min-w-0 rounded-md @4xl:flex-1" />
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
          <Skeleton className="h-10 w-[9.5rem] shrink-0 rounded-md sm:hidden" />
          <Skeleton className="hidden h-10 w-56 rounded-md sm:block @4xl:w-64" />
          <Skeleton className="h-10 w-10 shrink-0 rounded-md sm:w-28" />
          {hasViewSwitch ? (
            <Skeleton className="ml-auto h-10 w-20 shrink-0 rounded-full sm:w-40" />
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {NOTES_ARCHIVE.quickFilters.map((option) => (
          <Skeleton className="h-8 w-24 rounded-full" key={option} />
        ))}
      </div>
    </div>
  );
}
