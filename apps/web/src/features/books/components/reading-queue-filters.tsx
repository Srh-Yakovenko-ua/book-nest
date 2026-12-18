"use client";

import { useTranslations } from "next-intl";

import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { UiIcon } from "@/components/icons";
import { ChipGroup } from "@/components/ui/chip-group";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { queuePriorities } from "@/lib/book-status";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import { useBookFilterFacets } from "../api/use-book-filter-facets";
import { isUnreadReadingStatus } from "../model/book-reading-action";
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

const QUEUE_STATUS_VALUES = LIBRARY_STATUS_VALUES.filter(
  (status) => isUnreadReadingStatus(status) || status === "paused" || status === "dnf",
);

type ReadingQueueFiltersProps = {
  activeCount: number;
  onApply: (next: QueueFilterState) => void;
  onRememberEntity: (id: string, name: string) => void;
  resolveEntityName: (id: string) => string | undefined;
  state: QueueFilterState;
};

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

  const bookFacets = useBookFilterFacets("queue");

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
        onRetry={bookFacets.retry}
        options={bookFacets.genreOptions}
        status={bookFacets.status}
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
        isSearching={bookFacets.isSearching}
        label={t("sections.author")}
        onChange={(author) => patchDraft({ author })}
        onRememberName={onRememberEntity}
        onRetry={bookFacets.retry}
        onSearchChange={bookFacets.searchAuthors}
        options={bookFacets.authorOptions}
        resolveLabel={(id) => bookFacets.authorName(id) ?? resolveEntityName(id)}
        status={bookFacets.status}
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
