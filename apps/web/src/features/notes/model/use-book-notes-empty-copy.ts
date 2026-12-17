"use client";

import { useTranslations } from "next-intl";

import type { EmptyStateEntry } from "@/lib/empty-states";

import type { NotesArchiveEmptyReason } from "./notes-archive-list-state";

export type BookNotesEmptyCopy = Record<
  Extract<NotesArchiveEmptyReason, "combined" | "filters" | "library" | "search">,
  EmptyStateEntry
>;

export function useBookNotesEmptyCopy(): BookNotesEmptyCopy {
  const t = useTranslations("notes");
  const tFilters = useTranslations("common.filters");

  return {
    combined: {
      desc: t("bookTab.emptyCriteria.description"),
      illu: "empty-search",
      primary: { icon: "x", label: tFilters("clearAll") },
      title: t("bookTab.emptyCriteria.title"),
    },
    filters: {
      desc: t("archive.emptyFilters.description"),
      illu: "empty-search",
      primary: { icon: "x", label: tFilters("clearAll") },
      title: t("bookTab.emptyFilters.title"),
    },
    library: {
      desc: t("bookTab.empty.description"),
      illu: "empty-notes",
      title: t("bookTab.empty.title"),
    },
    search: {
      desc: t("bookTab.emptySearch.description"),
      illu: "empty-search",
      primary: { icon: "x", label: t("archive.toolbar.searchClear") },
      title: t("bookTab.emptySearch.title"),
    },
  };
}
