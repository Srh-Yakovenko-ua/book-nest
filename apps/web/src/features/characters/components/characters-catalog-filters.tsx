"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { LibraryTagFilter } from "@/features/books";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type {
  CharactersCatalogAdvancedFilters,
  CharactersCatalogState,
} from "../model/characters-catalog-query";
import type { CatalogSpeciesNames } from "../model/use-catalog-species-names";
import type { CharactersCatalogAdvancedPatch } from "../model/use-characters-catalog-query";

import { useCatalogDraftFacets } from "../api/use-catalog-draft-facets";
import {
  ATTITUDE_OPTIONS,
  BOOK_CHARACTER_IMPORTANCE,
  BOOK_CHARACTER_ROLE,
  GENDER_OPTIONS,
} from "../model/character-options";
import {
  CHARACTERS_CATALOG_ADVANCED_EMPTY,
  pickAdvancedFilters,
} from "../model/characters-catalog-query";
import { CharactersBookFilter } from "./characters-book-filter";
import { CharactersEnumFacetFilter } from "./characters-enum-facet-filter";
import { CharactersGroupFilter } from "./characters-group-filter";
import { CharactersSeriesFilter } from "./characters-series-filter";
import { CharactersSpeciesFilter } from "./characters-species-filter";
import { CharactersSpoilerFilter } from "./characters-spoiler-filter";

type CharactersCatalogFiltersProps = {
  activeCount: number;
  onApply: (patch: CharactersCatalogAdvancedPatch) => void;
  speciesNames: CatalogSpeciesNames;
  state: CharactersCatalogState;
};

export function CharactersCatalogFilters({
  activeCount,
  onApply,
  speciesNames,
  state,
}: CharactersCatalogFiltersProps) {
  const t = useTranslations("characters.catalog.filters");
  const tAttitude = useTranslations("characters.attitude");
  const tGender = useTranslations("characters.gender");
  const tImportance = useTranslations("characters.importance");
  const tRole = useTranslations("characters.roleType");
  const spoilersTitleId = useId();
  const filterDraft = useFilterDraft<CharactersCatalogAdvancedFilters>({
    committed: pickAdvancedFilters(state),
    defaults: CHARACTERS_CATALOG_ADVANCED_EMPTY,
    isEqual: areFilterValuesEqual,
    onApply,
  });
  const { draft, patchDraft, setDraft } = filterDraft;
  const facets = useCatalogDraftFacets({
    draft: filterDraft.open && filterDraft.isValid ? draft : null,
    state,
  });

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
      <FilterSection title={t("attitude")}>
        <CharactersEnumFacetFilter
          counts={facets.counts?.attitude}
          countsPending={facets.countsPending}
          label={t("attitude")}
          labelOf={(option) => tAttitude(option)}
          onChange={(attitude) => patchDraft({ attitude })}
          options={ATTITUDE_OPTIONS}
          value={draft.attitude}
        />
      </FilterSection>

      <FilterSection title={t("importance")}>
        <CharactersEnumFacetFilter
          counts={facets.counts?.importance}
          countsPending={facets.countsPending}
          label={t("importance")}
          labelOf={(option) => tImportance(option)}
          onChange={(importance) => patchDraft({ importance })}
          options={BOOK_CHARACTER_IMPORTANCE.options}
          value={draft.importance}
        />
      </FilterSection>

      <FilterSection title={t("role")}>
        <CharactersEnumFacetFilter
          counts={facets.counts?.role}
          countsPending={facets.countsPending}
          label={t("role")}
          labelOf={(option) => tRole(option)}
          onChange={(role) => patchDraft({ role })}
          options={BOOK_CHARACTER_ROLE.options}
          value={draft.role}
        />
      </FilterSection>

      <FilterSection title={t("groups")}>
        <CharactersGroupFilter
          counts={facets.counts?.group}
          countsPending={facets.countsPending}
          onChange={(groupId) => patchDraft({ groupId })}
          value={draft.groupId}
        />
      </FilterSection>

      <FilterSection title={t("tags")}>
        <LibraryTagFilter
          emptyLabel={t("tagEmpty")}
          id="characters-filter-tag"
          label={t("tags")}
          onAdd={(tag) =>
            setDraft((current) => ({ ...current, tagId: [...current.tagId, tag.id] }))
          }
          onRemove={(id) =>
            setDraft((current) => ({
              ...current,
              tagId: current.tagId.filter((value) => value !== id),
            }))
          }
          placeholder={t("tagPlaceholder")}
          removeLabel={(name) => t("removeTag", { name })}
          resolveName={() => undefined}
          searchingLabel={t("tagSearching")}
          suggestionsHeading={t("tagSuggestions")}
          value={draft.tagId}
        />
      </FilterSection>

      <FilterSection title={t("series")}>
        <CharactersSeriesFilter
          onChange={(seriesId) => patchDraft({ seriesId })}
          value={draft.seriesId}
        />
      </FilterSection>

      <FilterSection title={t("book")}>
        <CharactersBookFilter onChange={(bookId) => patchDraft({ bookId })} value={draft.bookId} />
      </FilterSection>

      <FilterSection title={t("gender")}>
        <CharactersEnumFacetFilter
          counts={facets.counts?.gender}
          countsPending={facets.countsPending}
          label={t("gender")}
          labelOf={(option) => tGender(option)}
          onChange={(gender) => patchDraft({ gender })}
          options={GENDER_OPTIONS}
          value={draft.gender}
        />
      </FilterSection>

      <FilterSection title={t("species")}>
        <CharactersSpeciesFilter
          counts={facets.counts?.species}
          names={speciesNames}
          onChange={(speciesId) => patchDraft({ speciesId })}
          value={draft.speciesId}
        />
      </FilterSection>

      <FilterSection title={t("spoilers")} titleId={spoilersTitleId}>
        <CharactersSpoilerFilter
          onChange={(spoilers) => patchDraft({ spoilers })}
          titleId={spoilersTitleId}
          value={draft.spoilers}
        />
      </FilterSection>
    </FilterSheet>
  );
}
