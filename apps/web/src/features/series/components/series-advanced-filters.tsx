"use client";

import { useTranslations } from "next-intl";

import { NumberRangeField } from "@/components/filters/fields/number-range-field";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { Slider } from "@/components/ui/slider";
import { AuthorFilterField, GenreFilterField, useBookFilterFacets } from "@/features/books";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { SeriesAdvancedFilters as SeriesAdvancedFiltersValue } from "../model/series-derive";

import {
  countActiveSeriesFilters,
  EMPTY_SERIES_ADVANCED_FILTERS,
  isSeriesAdvancedFilterValid,
  SERIES_COMPLETENESS_VALUES,
  SERIES_READING_FILTERS,
  SERIES_STATUS_FILTERS,
} from "../model/series-derive";

type SeriesAdvancedFiltersProps = {
  filters: SeriesAdvancedFiltersValue;
  onApply: (next: SeriesAdvancedFiltersValue) => void;
  onRememberAuthor: (id: string, name: string) => void;
  resolveAuthorName: (id: string) => string | undefined;
};

const SERIES_FILTER_BOUNDS = {
  books: { min: 0 },
  progress: { max: 100, min: 0, step: 5 },
} as const;

export function SeriesAdvancedFilters({
  filters,
  onApply,
  onRememberAuthor,
  resolveAuthorName,
}: SeriesAdvancedFiltersProps) {
  const t = useTranslations("series.filters");
  const tCompleteness = useTranslations("series.filters.completeness");
  const tStatus = useTranslations("series.statusFilter");
  const tReading = useTranslations("series.readingFilter");
  const filterDraft = useFilterDraft({
    committed: filters,
    defaults: EMPTY_SERIES_ADVANCED_FILTERS,
    isEqual: areFilterValuesEqual,
    onApply,
    validate: isSeriesAdvancedFilterValid,
  });
  const { draft, patchDraft } = filterDraft;

  const bookFacets = useBookFilterFacets("series");

  const { progress } = SERIES_FILTER_BOUNDS;
  const progressLow = draft.progressMin ?? progress.min;
  const progressHigh = draft.progressMax ?? progress.max;
  const progressIsAny = progressLow <= progress.min && progressHigh >= progress.max;

  return (
    <FilterSheet
      activeCount={countActiveSeriesFilters(filters)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("sections.status")}>
        <ChipGroup
          mode="single"
          onValueChange={(next) => {
            const status = SERIES_STATUS_FILTERS.find((value) => value === next);
            if (status !== undefined) patchDraft({ status: status === "all" ? null : status });
          }}
          options={SERIES_STATUS_FILTERS.map((value) => ({ label: tStatus(value), value }))}
          size="sm"
          value={draft.status ?? "all"}
        />
      </FilterSection>

      <FilterSection title={t("sections.reading")}>
        <ChipGroup
          mode="single"
          onValueChange={(next) => {
            const reading = SERIES_READING_FILTERS.find((value) => value === next);
            if (reading !== undefined) patchDraft({ reading: reading === "all" ? null : reading });
          }}
          options={SERIES_READING_FILTERS.map((value) => ({ label: tReading(value), value }))}
          size="sm"
          value={draft.reading ?? "all"}
        />
      </FilterSection>

      <GenreFilterField
        label={t("sections.genre")}
        onChange={(genres) => patchDraft({ genres })}
        onRetry={bookFacets.retry}
        options={bookFacets.genreOptions}
        status={bookFacets.status}
        value={draft.genres}
      />
      <AuthorFilterField
        isSearching={bookFacets.isSearching}
        label={t("sections.author")}
        onChange={(authorIds) => patchDraft({ authorIds })}
        onRememberName={onRememberAuthor}
        onRetry={bookFacets.retry}
        onSearchChange={bookFacets.searchAuthors}
        options={bookFacets.authorOptions}
        resolveLabel={(id) => bookFacets.authorName(id) ?? resolveAuthorName(id)}
        status={bookFacets.status}
        value={draft.authorIds}
      />

      <FilterSection title={t("sections.progress")}>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-muted-foreground tabular-nums">
            {progressIsAny
              ? t("progressAny")
              : t("progressRange", { max: progressHigh, min: progressLow })}
          </p>
          <Slider
            className="max-sm:py-5"
            max={progress.max}
            min={progress.min}
            onValueChange={([low = progress.min, high = progress.max]) =>
              patchDraft({
                progressMax: high >= progress.max ? null : high,
                progressMin: low <= progress.min ? null : low,
              })
            }
            step={progress.step}
            thumbLabels={[t("range.progressMin"), t("range.progressMax")]}
            value={[progressLow, progressHigh]}
          />
        </div>
      </FilterSection>

      <FilterSection title={t("sections.booksCount")}>
        <NumberRangeField
          id="series-filter-books"
          maxLabel={t("range.booksMax")}
          min={SERIES_FILTER_BOUNDS.books.min}
          minLabel={t("range.booksMin")}
          onChange={({ from, to }) => patchDraft({ booksMax: to, booksMin: from })}
          value={{ from: draft.booksMin, to: draft.booksMax }}
        />
      </FilterSection>

      <FilterSection description={t("completenessHint")} title={t("sections.completeness")}>
        <ChipGroup
          mode="multi"
          onValueChange={(next) =>
            patchDraft({
              completeness: SERIES_COMPLETENESS_VALUES.filter((value) => next.includes(value)),
            })
          }
          options={SERIES_COMPLETENESS_VALUES.map((value) => ({
            label: tCompleteness(value),
            value,
          }))}
          size="sm"
          value={draft.completeness}
        />
      </FilterSection>
    </FilterSheet>
  );
}
