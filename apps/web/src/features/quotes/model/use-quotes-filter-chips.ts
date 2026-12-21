"use client";

import type { QuotesFacetsView } from "@app/shared";

import { useLocale, useTranslations } from "next-intl";

import type { ActiveFilterChip } from "@/components/catalog/active-filters";
import type { FacetOptionsStatus } from "@/components/facet-multiselect";

import { rangeLabel } from "@/lib/filter-chips";
import { formatDate } from "@/lib/format";

import { useQuotesFacetsStableOptions } from "../api/use-quotes-facets-stable-options";
import {
  quoteBookIds,
  quoteCreatedRange,
  type QuotesAdvancedPatch,
  type QuotesHiddenSearch,
  type QuotesQueryState,
} from "./quotes-query";

type UseQuotesFilterChipsOptions = {
  facets: QuotesFacetsView | undefined;
  facetsStatus: FacetOptionsStatus;
  hiddenSearch: QuotesHiddenSearch;
  onApplyAdvanced: (patch: QuotesAdvancedPatch) => void;
  state: QuotesQueryState;
};

export function useQuotesFilterChips({
  facets,
  facetsStatus,
  hiddenSearch,
  onApplyAdvanced,
  state,
}: UseQuotesFilterChipsOptions): ActiveFilterChip[] {
  const locale = useLocale();
  const t = useTranslations("books.library.activeFilters");
  const tHiddenSearch = useTranslations("common.spoiler.hiddenSearch");
  const tQuotes = useTranslations("quotes.activeFilters");
  const tCommon = useTranslations("common");
  const tUnavailable = useTranslations("common.filters.unavailable");
  const stableOptions = useQuotesFacetsStableOptions();

  const chips: ActiveFilterChip[] = [];
  const books = quoteBookIds(state);
  const titleById = new Map([
    ...stableOptions.books.map((option) => [option.value, option.label] as const),
    ...(facets?.books ?? []).map((book) => [book.id, book.title] as const),
  ]);
  const nameById = new Map([
    ...stableOptions.authors.map((option) => [option.value, option.label] as const),
    ...(facets?.authors ?? []).map((author) => [author.id, author.name] as const),
  ]);

  function applyAdvanced(patch: Partial<QuotesAdvancedPatch>): void {
    onApplyAdvanced({
      author: state.author,
      book: books,
      createdFrom: state.createdFrom,
      createdTo: state.createdTo,
      ...patch,
    });
  }

  function unresolvedLabel(entity: "author" | "book"): string {
    return facetsStatus === "pending" ? tCommon("loading") : tUnavailable(entity);
  }

  for (const bookId of books) {
    chips.push({
      key: `book:${bookId}`,
      label: tQuotes("book", { title: titleById.get(bookId) ?? unresolvedLabel("book") }),
      onRemove: () => applyAdvanced({ book: books.filter((item) => item !== bookId) }),
    });
  }

  for (const authorId of state.author) {
    chips.push({
      key: `author:${authorId}`,
      label: t("author", { name: nameById.get(authorId) ?? unresolvedLabel("author") }),
      onRemove: () => applyAdvanced({ author: state.author.filter((item) => item !== authorId) }),
    });
  }

  const range = quoteCreatedRange(state);
  const createdLabel =
    range === null
      ? null
      : rangeLabel({
          from: (value) => tQuotes("createdFrom", { value: formatDate(value, locale) }),
          max: range.to,
          min: range.from,
          range: (min, max) =>
            tQuotes("createdRange", {
              from: formatDate(min, locale),
              to: formatDate(max, locale),
            }),
          to: (value) => tQuotes("createdTo", { value: formatDate(value, locale) }),
        });
  if (createdLabel !== null) {
    chips.push({
      key: "created",
      label: createdLabel,
      onRemove: () => applyAdvanced({ createdFrom: null, createdTo: null }),
    });
  }

  if (hiddenSearch.applied) {
    chips.push({
      key: "hiddenSearch",
      label: tHiddenSearch("chip"),
      onRemove: () => hiddenSearch.setApplied(false),
    });
  }

  return chips;
}
