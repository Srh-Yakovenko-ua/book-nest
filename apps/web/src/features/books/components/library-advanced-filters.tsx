"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { FacetOption } from "@/components/facet-multiselect";

import { FilterSheet } from "@/components/filters/filter-sheet";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { facetOptionsStatus } from "@/lib/filters/facet-options";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type {
  LibraryPublisherContext,
  LibraryQueryState,
  LibraryScope,
} from "../model/library-query";
import type { UseLibraryQueryResult } from "../model/use-library-query";

import { useBookFacets } from "../api/use-book-facets";
import {
  countLibraryAdvancedFilters,
  isLibraryAdvancedFilterValid,
  LIBRARY_ADVANCED_FILTER_DEFAULTS,
  libraryAdvancedFilterValuesOf,
  toLibraryAdvancedFilterPatch,
} from "../model/library-advanced-filter-values";
import {
  LIBRARY_AGE_CATEGORY_VALUES,
  LIBRARY_BOOK_TYPE_VALUES,
  LIBRARY_FORMAT_VALUES,
  LIBRARY_LANGUAGE_VALUES,
  LIBRARY_STATUS_VALUES,
  scopedOwnerValues,
} from "../model/library-query";
import {
  AuthorFilterField,
  GenreFilterField,
  PublisherFilterField,
  TagFilterField,
} from "./filters/entity-filter-fields";
import {
  AgeCategoryFilterField,
  BookTypeFilterField,
  CoverFilterField,
  LanguageFilterField,
} from "./filters/metadata-filter-fields";
import {
  PageCountFilterField,
  PublicationYearFilterField,
  RatingFilterField,
} from "./filters/range-filter-fields";
import {
  BookFormatFilter,
  OwnershipStatusFilterField,
  ReadingStatusFilterField,
} from "./filters/status-filter-fields";

type LibraryAdvancedFiltersProps = {
  onRememberEntity: (id: string, name: string) => void;
  publisherContext?: LibraryPublisherContext;
  resolveEntityName: (id: string) => string | undefined;
  scope: LibraryScope;
  setState: UseLibraryQueryResult["setState"];
  state: LibraryQueryState;
};

const FACET_SEARCH_DEBOUNCE_MS = 250;

export function LibraryAdvancedFilters({
  onRememberEntity,
  publisherContext,
  resolveEntityName,
  scope,
  setState,
  state,
}: LibraryAdvancedFiltersProps) {
  const t = useTranslations("books.library.filters");
  const filterDraft = useFilterDraft({
    committed: libraryAdvancedFilterValuesOf(state),
    defaults: LIBRARY_ADVANCED_FILTER_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply: (values) => void setState(toLibraryAdvancedFilterPatch(values)),
    scopeKey: publisherContext?.publisherId ?? scope,
    validate: isLibraryAdvancedFilterValid,
  });
  const { draft, patchDraft } = filterDraft;

  const [authorTerm, setAuthorTerm] = useState("");
  const debouncedAuthorTerm = useDebouncedValue(authorTerm, FACET_SEARCH_DEBOUNCE_MS);
  const facets = useBookFacets(
    scope === "favorites" ? "favorites" : scope,
    debouncedAuthorTerm,
    publisherContext,
  );
  const authorFacetOptions: FacetOption[] = (facets.data?.authors ?? []).map((author) => ({
    count: author.count,
    label: author.name,
    value: author.id,
  }));
  const genreFacetOptions: FacetOption[] = (facets.data?.genres ?? []).map((genre) => ({
    count: genre.count,
    label: genre.name,
    value: genre.key,
  }));
  const retryFacets = () => void facets.refetch();

  return (
    <FilterSheet
      activeCount={countLibraryAdvancedFilters(state)}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <ReadingStatusFilterField
        label={t("sections.readingStatus")}
        onChange={(status) => patchDraft({ status })}
        options={LIBRARY_STATUS_VALUES}
        value={draft.status}
      />
      <OwnershipStatusFilterField
        label={t("sections.ownershipStatus")}
        onChange={(owner) => patchDraft({ owner })}
        options={scopedOwnerValues(scope)}
        value={draft.owner}
      />
      <BookFormatFilter
        onValueChange={(format) => patchDraft({ format })}
        options={LIBRARY_FORMAT_VALUES}
        value={draft.format}
      />
      <GenreFilterField
        label={t("sections.genre")}
        onChange={(genre) => patchDraft({ genre })}
        onRetry={retryFacets}
        options={genreFacetOptions}
        status={facetOptionsStatus(facets)}
        value={draft.genre}
      />
      <TagFilterField
        id="library-filter-tag"
        label={t("sections.tag")}
        onChange={(tag) => patchDraft({ tag })}
        onRememberName={onRememberEntity}
        resolveName={resolveEntityName}
        value={draft.tag}
      />
      <AgeCategoryFilterField
        label={t("sections.ageCategory")}
        onChange={(ageCategory) => patchDraft({ ageCategory })}
        options={LIBRARY_AGE_CATEGORY_VALUES}
        value={draft.ageCategory}
      />
      <LanguageFilterField
        label={t("sections.language")}
        onChange={(language) => patchDraft({ language })}
        options={LIBRARY_LANGUAGE_VALUES}
        value={draft.language}
      />
      <AuthorFilterField
        isSearching={facets.isFetching}
        label={t("sections.author")}
        onChange={(author) => patchDraft({ author })}
        onRememberName={onRememberEntity}
        onRetry={retryFacets}
        onSearchChange={setAuthorTerm}
        options={authorFacetOptions}
        resolveLabel={resolveEntityName}
        status={facetOptionsStatus(facets)}
        value={draft.author}
      />
      {publisherContext === undefined ? (
        <PublisherFilterField
          id="library-filter-publisher"
          label={t("sections.publisher")}
          onChange={(publisher) => patchDraft({ publisher })}
          onRememberName={onRememberEntity}
          resolveName={resolveEntityName}
          value={draft.publisher}
        />
      ) : null}
      <BookTypeFilterField
        label={t("sections.bookType")}
        onChange={(bookType) => patchDraft({ bookType })}
        options={LIBRARY_BOOK_TYPE_VALUES}
        value={draft.bookType}
      />
      <RatingFilterField
        label={t("sections.rating")}
        onChange={({ from, to }) => patchDraft({ ratingMax: to, ratingMin: from })}
        value={{ from: draft.ratingMin, to: draft.ratingMax }}
      />
      <PublicationYearFilterField
        label={t("sections.year")}
        onChange={({ from, to }) => patchDraft({ yearMax: to, yearMin: from })}
        value={{ from: draft.yearMin, to: draft.yearMax }}
      />
      <PageCountFilterField
        label={t("sections.pages")}
        onChange={({ from, to }) => patchDraft({ pagesMax: to, pagesMin: from })}
        value={{ from: draft.pagesMin, to: draft.pagesMax }}
      />
      <CoverFilterField
        label={t("sections.cover")}
        onChange={(hasCover) => patchDraft({ hasCover })}
        value={draft.hasCover}
      />
    </FilterSheet>
  );
}
