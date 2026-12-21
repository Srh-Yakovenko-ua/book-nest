"use client";

import type { QuotesFacetsView } from "@app/shared";

import { useTranslations } from "next-intl";

import type { FacetOptionsStatus } from "@/components/facet-multiselect";

import { FacetMultiselect } from "@/components/facet-multiselect";
import { DateRangeField } from "@/components/filters/fields/calendar-range-fields";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { withSelectedFacetOptions } from "@/lib/filters/facet-options";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type {
  QuotesAdvancedPatch,
  QuotesHiddenSearch,
  QuotesQueryState,
} from "../model/quotes-query";

import { useQuotesFacetsStableOptions } from "../api/use-quotes-facets-stable-options";
import {
  activeQuoteFilterCount,
  isQuotesAdvancedValid,
  QUOTES_ADVANCED_DEFAULTS,
  quotesAdvancedValuesOf,
} from "../model/quotes-query";
import { QuotesHiddenSearchField } from "./quotes-hidden-search-field";

type QuotesAdvancedFiltersProps = {
  facets: QuotesFacetsView | undefined;
  facetsCurrent: boolean;
  facetsStatus: FacetOptionsStatus;
  hiddenSearch?: QuotesHiddenSearch;
  onApply: (patch: QuotesAdvancedPatch) => void;
  onRetryFacets: () => void;
  state: QuotesQueryState;
};

type QuotesFilterDraft = QuotesAdvancedPatch & { includeHiddenSearch?: boolean };

export function QuotesAdvancedFilters({
  facets,
  facetsCurrent,
  facetsStatus,
  hiddenSearch,
  onApply,
  onRetryFacets,
  state,
}: QuotesAdvancedFiltersProps) {
  const t = useTranslations("quotes.advancedFilters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const stableOptions = useQuotesFacetsStableOptions();
  const committed = quotesAdvancedValuesOf(state);
  const filterDraft = useFilterDraft<QuotesFilterDraft>({
    committed:
      hiddenSearch === undefined
        ? committed
        : { ...committed, includeHiddenSearch: hiddenSearch.applied },
    defaults:
      hiddenSearch === undefined
        ? QUOTES_ADVANCED_DEFAULTS
        : { ...QUOTES_ADVANCED_DEFAULTS, includeHiddenSearch: false },
    isEqual: areFilterValuesEqual,
    onApply: ({ includeHiddenSearch, ...patch }) => {
      if (!areFilterValuesEqual(patch, committed)) onApply(patch);
      hiddenSearch?.setApplied(includeHiddenSearch ?? false);
    },
    validate: isQuotesAdvancedValid,
  });
  const { draft, patchDraft } = filterDraft;
  const hiddenSearchCount = hiddenSearch?.applied === true ? 1 : 0;

  const countsKnown = facetsCurrent && !filterDraft.isDirty;

  function unresolvedLabel(entity: "author" | "book"): string {
    return facetsStatus === "pending" ? tCommon("loading") : tUnavailable(entity);
  }

  const bookOptions = withSelectedFacetOptions({
    countsKnown,
    fallbackLabel: () => unresolvedLabel("book"),
    options: (facets?.books ?? []).map((book) => ({
      count: book.count,
      label: book.title,
      value: book.id,
    })),
    optionsComplete: true,
    selected: draft.book,
    stableOptions: stableOptions.books,
  });
  const authorOptions = withSelectedFacetOptions({
    countsKnown,
    fallbackLabel: () => unresolvedLabel("author"),
    options: (facets?.authors ?? []).map((author) => ({
      count: author.count,
      label: author.name,
      value: author.id,
    })),
    optionsComplete: true,
    selected: draft.author,
    stableOptions: stableOptions.authors,
  });

  return (
    <FilterSheet
      activeCount={activeQuoteFilterCount(state) + hiddenSearchCount}
      canApply={filterDraft.canApply}
      canReset={filterDraft.canReset}
      description={t("description")}
      onApply={filterDraft.applyDraft}
      onOpenChange={filterDraft.changeOpen}
      onReset={filterDraft.resetDraft}
      open={filterDraft.open}
    >
      <FilterSection title={t("sections.books")}>
        <FacetMultiselect
          emptyText={t("books.empty")}
          fallbackLabel={() => unresolvedLabel("book")}
          label={t("sections.books")}
          onRetry={onRetryFacets}
          onValueChange={(book) => patchDraft({ book })}
          options={bookOptions}
          placeholder={t("books.placeholder")}
          searchPlaceholder={t("books.search")}
          selectedText={(count) => t("books.selected", { count })}
          status={facetsStatus}
          value={draft.book}
        />
      </FilterSection>

      <FilterSection title={t("sections.authors")}>
        <FacetMultiselect
          emptyText={t("authors.empty")}
          fallbackLabel={() => unresolvedLabel("author")}
          label={t("sections.authors")}
          onRetry={onRetryFacets}
          onValueChange={(author) => patchDraft({ author })}
          options={authorOptions}
          placeholder={t("authors.placeholder")}
          searchPlaceholder={t("authors.search")}
          selectedText={(count) => t("authors.selected", { count })}
          status={facetsStatus}
          value={draft.author}
        />
      </FilterSection>

      <FilterSection title={t("sections.created")}>
        <DateRangeField
          id="quotes-filter-created"
          maxLabel={t("range.to")}
          minLabel={t("range.from")}
          onChange={({ from, to }) => patchDraft({ createdFrom: from, createdTo: to })}
          value={{ from: draft.createdFrom, to: draft.createdTo }}
        />
      </FilterSection>

      {hiddenSearch === undefined ? null : (
        <QuotesHiddenSearchField
          checked={draft.includeHiddenSearch ?? false}
          onCheckedChange={(includeHiddenSearch) => patchDraft({ includeHiddenSearch })}
        />
      )}
    </FilterSheet>
  );
}
