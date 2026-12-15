"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import type { FacetOption } from "@/components/facet-multiselect";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { UiIcon } from "@/components/icons";
import { ChipGroup } from "@/components/ui/chip-group";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { queuePriorities } from "@/lib/book-status";
import { facetOptionsStatus } from "@/lib/filters/facet-options";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import { useBookFacets } from "../api/use-book-facets";
import {
  LIBRARY_AGE_CATEGORY_VALUES,
  LIBRARY_BOOK_TYPE_VALUES,
  LIBRARY_FORMAT_VALUES,
  LIBRARY_LANGUAGE_VALUES,
  LIBRARY_STATUS_VALUES,
  scopedOwnerValues,
} from "../model/library-query";
import {
  EMPTY_QUEUE_FILTERS,
  isQueueFilterValid,
  QUEUE_PRIORITY_VALUES,
  type QueueFilterState,
} from "../model/reading-queue-filters";
import { shouldShowReadingQueue } from "../model/reading-queue-visibility";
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

const QUEUE_STATUS_VALUES = LIBRARY_STATUS_VALUES.filter(shouldShowReadingQueue);

type ReadingQueueFiltersProps = {
  activeCount: number;
  onApply: (next: QueueFilterState) => void;
  onRememberEntity: (id: string, name: string) => void;
  resolveEntityName: (id: string) => string | undefined;
  state: QueueFilterState;
};

const FACET_SEARCH_DEBOUNCE_MS = 250;

export function ReadingQueueFilters({
  activeCount,
  onApply,
  onRememberEntity,
  resolveEntityName,
  state,
}: ReadingQueueFiltersProps) {
  const t = useTranslations("books.library.filters");
  const tQueue = useTranslations("readingQueue.filters");
  const tPriority = useTranslations("books.organization.priority");
  const filterDraft = useFilterDraft({
    committed: state,
    defaults: EMPTY_QUEUE_FILTERS,
    isEqual: areFilterValuesEqual,
    onApply,
    validate: isQueueFilterValid,
  });
  const { draft, patchDraft } = filterDraft;

  const [authorTerm, setAuthorTerm] = useState("");
  const debouncedAuthorTerm = useDebouncedValue(authorTerm, FACET_SEARCH_DEBOUNCE_MS);
  const facets = useBookFacets("queue", debouncedAuthorTerm);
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
      activeCount={activeCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={tQueue("priority")}>
        <ChipGroup
          label={tQueue("priority")}
          mode="multi"
          onValueChange={(next) =>
            patchDraft({ priority: QUEUE_PRIORITY_VALUES.filter((value) => next.includes(value)) })
          }
          options={QUEUE_PRIORITY_VALUES.map((value) => {
            const entry = queuePriorities.find((item) => item.value === value);
            return {
              icon: entry ? <UiIcon name={entry.icon} /> : undefined,
              label: tPriority(`${value}.label`),
              value,
            };
          })}
          size="sm"
          value={draft.priority}
        />
      </FilterSection>
      <ReadingStatusFilterField
        label={t("sections.readingStatus")}
        onChange={(status) => patchDraft({ status })}
        options={QUEUE_STATUS_VALUES}
        value={draft.status}
      />
      <OwnershipStatusFilterField
        label={t("sections.ownershipStatus")}
        onChange={(owner) => patchDraft({ owner })}
        options={scopedOwnerValues("all")}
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
        id="reading-queue-filter-tag"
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
      <PublisherFilterField
        id="reading-queue-filter-publisher"
        label={t("sections.publisher")}
        onChange={(publisher) => patchDraft({ publisher })}
        onRememberName={onRememberEntity}
        resolveName={resolveEntityName}
        value={draft.publisher}
      />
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
