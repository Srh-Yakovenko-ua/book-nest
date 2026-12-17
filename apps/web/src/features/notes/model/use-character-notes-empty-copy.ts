"use client";

import { useTranslations } from "next-intl";

import type { EmptyStateEntry } from "@/lib/empty-states";

import type { NotesArchiveEmptyReason } from "./notes-archive-list-state";
import type { CharacterNotesTabScope } from "./use-character-notes-tab-query";

export type CharacterNotesEmptyCopy = Record<
  Extract<NotesArchiveEmptyReason, "combined" | "library" | "search">,
  EmptyStateEntry
>;

type CharacterNotesEmptyCopyInput = {
  scopeKind: CharacterNotesTabScope["kind"];
  showsAllBooks: boolean;
};

const EMPTY_SCOPE_TITLE_KEYS = {
  book: "bookTitle",
  global: "title",
  subset: "subsetTitle",
} as const satisfies Record<CharacterNotesTabScope["kind"], string>;

export function useCharacterNotesEmptyCopy({
  scopeKind,
  showsAllBooks,
}: CharacterNotesEmptyCopyInput): CharacterNotesEmptyCopy {
  const t = useTranslations("notes");
  const tFilters = useTranslations("common.filters");
  const tRecovery = useTranslations("characters.page.hub.contextRecovery");

  return {
    combined: {
      desc: t("archive.emptySearch.description"),
      illu: "empty-search",
      primary: { icon: "x", label: tFilters("clearAll") },
      title: t("characterTab.emptySearch.title"),
    },
    library: {
      desc: t("characterTab.empty.description"),
      illu: "empty-notes",
      primary: showsAllBooks ? { icon: "globe", label: tRecovery("showAllBooks") } : undefined,
      title: t(`characterTab.empty.${EMPTY_SCOPE_TITLE_KEYS[scopeKind]}`),
    },
    search: {
      desc: t("characterTab.emptySearch.description"),
      illu: "empty-search",
      primary: { icon: "x", label: t("archive.toolbar.searchClear") },
      title: t("characterTab.emptySearch.title"),
    },
  };
}
