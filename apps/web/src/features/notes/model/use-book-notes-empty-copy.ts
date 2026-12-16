"use client";

import { useTranslations } from "next-intl";

import type { EmptyStateEntry } from "@/lib/empty-states";

import type { NotesArchiveEmptyReason } from "./notes-archive-list-state";

export type BookNotesEmptyCopy = Record<
  Extract<NotesArchiveEmptyReason, "filters" | "library" | "search">,
  EmptyStateEntry
>;

type BookNotesEmptyCopyInput = {
  hasFiltersBesidesSearch: boolean;
};

export function useBookNotesEmptyCopy({
  hasFiltersBesidesSearch,
}: BookNotesEmptyCopyInput): BookNotesEmptyCopy {
  const t = useTranslations("notes");
  const tFilters = useTranslations("common.filters");

  return {
    filters: {
      desc: t("archive.emptyFilters.description"),
      illu: "empty-search",
      primary: { icon: "x", label: tFilters("clearAll") },
      title: t("bookTab.emptyFilters.title"),
    },
    library: {
      desc: t("bookTab.empty.description"),
      illu: "empty-notes",
      primary: { icon: "plus", label: t("archive.addNote") },
      title: t("bookTab.empty.title"),
    },
    search: hasFiltersBesidesSearch
      ? {
          desc: t("bookTab.emptyCriteria.description"),
          illu: "empty-search",
          primary: { icon: "x", label: tFilters("clearAll") },
          title: t("bookTab.emptyCriteria.title"),
        }
      : {
          desc: t("bookTab.emptySearch.description"),
          illu: "empty-search",
          primary: { icon: "x", label: t("archive.toolbar.searchClear") },
          title: t("bookTab.emptySearch.title"),
        },
  };
}
