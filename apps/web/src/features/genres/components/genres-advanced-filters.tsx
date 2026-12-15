"use client";

import type { GenreGroupFacet } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";

import { NumberRangeField } from "@/components/filters/fields/number-range-field";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { ChipGroup } from "@/components/ui/chip-group";
import { Slider } from "@/components/ui/slider";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";
import { formatNumber } from "@/lib/format";

import type { GenresAdvancedFilters as GenresAdvancedFiltersValue } from "../model/genres-query";

import { GENRES_QUERY, isGenresAdvancedFilterValid } from "../model/genres-query";

const RATING_FORMAT = {
  maximumFractionDigits: 1,
  minimumFractionDigits: 1,
} as const satisfies Intl.NumberFormatOptions;

type GenresAdvancedFiltersProps = {
  activeCount: number;
  groups: GenreGroupFacet[] | undefined;
  onApply: (filters: GenresAdvancedFiltersValue) => void;
  value: GenresAdvancedFiltersValue;
};

export function GenresAdvancedFilters({
  activeCount,
  groups,
  onApply,
  value,
}: GenresAdvancedFiltersProps) {
  const t = useTranslations("genres.advancedFilters");
  const locale = useLocale();
  const filterDraft = useFilterDraft<GenresAdvancedFiltersValue>({
    committed: value,
    defaults: GENRES_QUERY.emptyAdvanced,
    isEqual: areFilterValuesEqual,
    onApply,
    validate: isGenresAdvancedFilterValid,
  });
  const { draft, patchDraft } = filterDraft;

  const { rating } = GENRES_QUERY;
  const ratingLow = draft.ratingMin ?? rating.min;
  const ratingHigh = draft.ratingMax ?? rating.max;
  const ratingIsAny = ratingLow <= rating.min && ratingHigh >= rating.max;

  return (
    <FilterSheet
      activeCount={activeCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("sections.groups")}>
        <ChipGroup
          label={t("sections.groups")}
          mode="multi"
          onValueChange={(group) => patchDraft({ group })}
          options={(groups ?? []).map((group) => ({ label: group.label, value: group.key }))}
          size="sm"
          value={draft.group}
        />
      </FilterSection>

      <FilterSection title={t("sections.books")}>
        <NumberRangeField
          id="genres-filter-books"
          maxLabel={t("books.max")}
          min={0}
          minLabel={t("books.min")}
          onChange={({ from, to }) => patchDraft({ booksMax: to, booksMin: from })}
          value={{ from: draft.booksMin, to: draft.booksMax }}
        />
      </FilterSection>

      <FilterSection title={t("sections.rating")}>
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-muted-foreground tabular-nums">
            {ratingIsAny
              ? t("rating.any")
              : `${formatNumber(ratingLow, locale, RATING_FORMAT)} – ${formatNumber(ratingHigh, locale, RATING_FORMAT)}`}
          </p>
          <Slider
            max={rating.max}
            min={rating.min}
            onValueChange={([low = rating.min, high = rating.max]) =>
              patchDraft({
                ratingMax: high >= rating.max ? null : high,
                ratingMin: low <= rating.min ? null : low,
              })
            }
            step={rating.step}
            thumbLabels={[t("rating.minLabel"), t("rating.maxLabel")]}
            value={[ratingLow, ratingHigh]}
          />
        </div>
      </FilterSection>
    </FilterSheet>
  );
}
