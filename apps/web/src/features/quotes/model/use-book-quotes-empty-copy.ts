"use client";

import { useTranslations } from "next-intl";

import type { EmptyStateEntry } from "@/lib/empty-states";

import type { BookQuotesEmptyReason } from "./book-quotes-list-state";

export function useBookQuotesEmptyCopy(): Record<BookQuotesEmptyReason, EmptyStateEntry> {
  const t = useTranslations("quotes");
  const tContentState = useTranslations("common.contentState");
  const tFilters = useTranslations("common.filters");
  const tSearch = useTranslations("common.collection.search");

  return {
    book: {
      desc: t("bookTab.empty.description"),
      illu: "empty-quotes",
      primary: { icon: "plus", label: t("actions.add") },
      title: t("bookTab.empty.title"),
    },
    combined: {
      desc: t("noResults.description"),
      illu: "empty-search",
      primary: { icon: "refresh", label: tFilters("clearAll") },
      title: t("noResults.title"),
    },
    filters: {
      desc: t("bookTab.emptyFilters.description"),
      illu: "empty-search",
      primary: { icon: "refresh", label: tFilters("clearAll") },
      title: t("bookTab.emptyFilters.title"),
    },
    search: {
      desc: t("bookTab.emptySearch.description"),
      illu: "empty-search",
      primary: { icon: "x", label: tSearch("clear") },
      title: tContentState("search.title"),
    },
  };
}
