"use client";

import type { QuoteSort } from "@app/shared";

import { useTranslations } from "next-intl";

import type { CollectionSortOption } from "@/components/catalog/responsive-sort-control";

type QuoteSortGroup = "added" | "book" | "legacy" | "page";

const QUOTE_SORT_GROUP = {
  book_author: "book",
  book_title: "book",
  favorites_first: "legacy",
  newest: "added",
  no_spoiler_first: "legacy",
  oldest: "added",
  page: "page",
  with_spoiler_first: "legacy",
} as const satisfies Record<QuoteSort, QuoteSortGroup>;

export function useQuoteSortOptions<T extends QuoteSort>(
  values: readonly T[],
): CollectionSortOption<T>[] {
  const t = useTranslations("quotes.sort");

  return values.map((value) => {
    const sort: QuoteSort = value;
    const group = QUOTE_SORT_GROUP[sort];
    return {
      groupKey: group,
      groupLabel: t(`mobile.groups.${group}`),
      label: t(`options.${sort}`),
      mobileLabel: t(`mobile.options.${sort}`),
      triggerLabel: t(`mobile.trigger.${sort}`),
      value,
    };
  });
}
