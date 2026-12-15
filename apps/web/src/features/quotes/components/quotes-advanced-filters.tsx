"use client";

import type { QuotesFacetsView } from "@app/shared";

import { useTranslations } from "next-intl";

import type { FacetOption, FacetOptionsStatus } from "@/components/facet-multiselect";

import { FacetMultiselect } from "@/components/facet-multiselect";
import { DateRangeField } from "@/components/filters/fields/calendar-range-fields";
import { FilterSection } from "@/components/filters/filter-section";
import { FilterSheet } from "@/components/filters/filter-sheet";
import { useFilterDraft } from "@/hooks/use-filter-draft";
import { areFilterValuesEqual } from "@/lib/filters/filter-equality";

import type { QuotesAdvancedPatch, QuotesQueryState } from "../model/quotes-query";

import {
  activeQuoteFilterCount,
  isQuotesAdvancedValid,
  QUOTES_ADVANCED_DEFAULTS,
  quotesAdvancedValuesOf,
} from "../model/quotes-query";

type QuotesAdvancedFiltersProps = {
  facets: QuotesFacetsView | undefined;
  facetsStatus: FacetOptionsStatus;
  onApply: (patch: QuotesAdvancedPatch) => void;
  onRetryFacets: () => void;
  state: QuotesQueryState;
};

export function QuotesAdvancedFilters({
  facets,
  facetsStatus,
  onApply,
  onRetryFacets,
  state,
}: QuotesAdvancedFiltersProps) {
  const t = useTranslations("quotes.advancedFilters");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const filterDraft = useFilterDraft({
    committed: quotesAdvancedValuesOf(state),
    defaults: QUOTES_ADVANCED_DEFAULTS,
    isEqual: areFilterValuesEqual,
    onApply,
    validate: isQuotesAdvancedValid,
  });
  const { draft, patchDraft } = filterDraft;

  const bookOptions: FacetOption[] = (facets?.books ?? []).map((book) => ({
    count: book.count,
    label: book.title,
    value: book.id,
  }));
  const authorOptions: FacetOption[] = (facets?.authors ?? []).map((author) => ({
    count: author.count,
    label: author.name,
    value: author.id,
  }));

  return (
    <FilterSheet
      activeCount={activeQuoteFilterCount(state)}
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
          fallbackLabel={() => tUnavailable("book")}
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
          fallbackLabel={() => tUnavailable("author")}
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
    </FilterSheet>
  );
}
