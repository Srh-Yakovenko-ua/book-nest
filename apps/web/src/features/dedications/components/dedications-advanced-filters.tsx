"use client";

import { useLocale, useTranslations } from "next-intl";

import type { FacetOptionsStatus } from "@/components/facet-multiselect";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { Button } from "@/components/ui/button";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { DedicationAdvancedFilters } from "../model/dedications-query";

import { DEDICATION_ADVANCED_DEFAULTS } from "../model/dedications-query";

export type DedicationGenreSource = {
  keys: readonly string[];
  name: (key: string) => string;
  onRetry: () => void;
  status: FacetOptionsStatus;
};

type DedicationsAdvancedFiltersProps = {
  genre: string;
  genres: DedicationGenreSource;
  onApply: (next: DedicationAdvancedFilters) => void;
};

type GenreChoicesProps = {
  genres: DedicationGenreSource;
  onChange: (genre: string) => void;
  selected: string;
  value: string;
};

const ANY_GENRE = "__any__";

export function DedicationsAdvancedFilters({
  genre,
  genres,
  onApply,
}: DedicationsAdvancedFiltersProps) {
  const t = useTranslations("dedications.toolbar");
  const filterDraft = useFilterDraft({
    committed: { genre },
    defaults: DEDICATION_ADVANCED_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply,
  });

  return (
    <FilterSheet
      activeCount={genre === "" ? 0 : 1}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("filtersDescription")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("genreLabel")}>
        <GenreChoices
          genres={genres}
          onChange={(next) => filterDraft.patchDraft({ genre: next })}
          selected={genre}
          value={filterDraft.draft.genre}
        />
      </FilterSection>
    </FilterSheet>
  );
}

function GenreChoices({ genres, onChange, selected, value }: GenreChoicesProps) {
  const t = useTranslations("dedications.toolbar");
  const tCommon = useTranslations("common");
  const tFilters = useTranslations("common.filters");
  const locale = useLocale();

  if (genres.status === "pending") {
    return <p className="text-sm text-muted-foreground">{tCommon("loading")}</p>;
  }

  if (genres.status === "error") {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-error">{tFilters("loadError")}</span>
        <Button
          className="max-sm:h-11"
          onClick={genres.onRetry}
          size="card"
          type="button"
          variant="secondary"
        >
          {tFilters("retry")}
        </Button>
      </div>
    );
  }

  const keys = [...new Set([...genres.keys, selected, value].filter((key) => key !== ""))];
  if (keys.length === 0) {
    return <p className="text-sm text-muted-foreground">{tFilters("emptyScope")}</p>;
  }

  const options = keys
    .map((key) => ({ label: genres.name(key), value: key }))
    .sort((left, right) => left.label.localeCompare(right.label, locale));

  return (
    <ChipGroup
      label={t("genreLabel")}
      mode="single"
      onValueChange={(next) => onChange(next === ANY_GENRE ? "" : next)}
      options={[{ label: t("genreAny"), value: ANY_GENRE }, ...options]}
      size="sm"
      value={value === "" ? ANY_GENRE : value}
    />
  );
}
