"use client";

import { useTranslations } from "next-intl";

import type { EmptyStateEntry } from "@/lib/empty-states";

import type { NotesArchiveEmptyReason } from "./notes-archive-list-state";
import type { CharacterNotesTabScope } from "./use-character-notes-tab-query";

export type CharacterNotesEmptyCopy = Record<
  Extract<NotesArchiveEmptyReason, "library" | "search">,
  EmptyStateEntry
>;

type CharacterNotesEmptyCopyInput = {
  hasFiltersBesidesSearch: boolean;
  scopeKind: CharacterNotesTabScope["kind"];
};

const EMPTY_SCOPE_TITLE_KEYS = {
  book: "bookTitle",
  global: "title",
  subset: "subsetTitle",
} as const satisfies Record<CharacterNotesTabScope["kind"], string>;

export function useCharacterNotesEmptyCopy({
  hasFiltersBesidesSearch,
  scopeKind,
}: CharacterNotesEmptyCopyInput): CharacterNotesEmptyCopy {
  const t = useTranslations("notes");
  const tFilters = useTranslations("common.filters");

  return {
    library: {
      desc: t("characterTab.empty.description"),
      illu: "empty-notes",
      primary: { icon: "plus", label: t("archive.addNote") },
      title: t(`characterTab.empty.${EMPTY_SCOPE_TITLE_KEYS[scopeKind]}`),
    },
    search: {
      desc: hasFiltersBesidesSearch
        ? t("archive.emptySearch.description")
        : t("characterTab.emptySearch.description"),
      illu: "empty-search",
      primary: {
        icon: "x",
        label: hasFiltersBesidesSearch ? tFilters("clearAll") : t("archive.toolbar.searchClear"),
      },
      title: t("characterTab.emptySearch.title"),
    },
  };
}
