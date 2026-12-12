import type { BookNoteSort, Nullable } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { CharacterDetailsTab } from "./character-routes";

import { toCharacterDetailsTab } from "./character-details-query";
import {
  CHARACTER_DETAILS_PARAMS,
  CHARACTER_DETAILS_TAB_DEFAULT,
  characterEditPathOf,
  characterPathOf,
} from "./character-routes";

type LegacyBookMove = {
  bookId: string;
  search: URLSearchParams;
  tab: Exclude<CharacterDetailsTab, "books">;
};

const LEGACY_NOTES_BOOK_SORT = "page" satisfies BookNoteSort;

export function mapLegacyCharacterDetailsHref({
  characterId,
  search,
}: {
  characterId: string;
  search: URLSearchParams;
}): Nullable<string> {
  const bookId = search.get(CHARACTER_DETAILS_PARAMS.bookId);
  const tab = toCharacterDetailsTab(
    search.get(CHARACTER_DETAILS_PARAMS.tab) ?? CHARACTER_DETAILS_TAB_DEFAULT,
  );
  const movesBook = bookId !== null && tab !== "books";
  if (!movesBook && !search.has(CHARACTER_DETAILS_PARAMS.view)) return null;

  const next = new URLSearchParams(search);
  next.delete(CHARACTER_DETAILS_PARAMS.view);
  if (bookId !== null && tab !== "books") moveLegacyBook({ bookId, search: next, tab });
  return characterPathOf({ characterId, search: next });
}

export function mapLegacyCharacterEditHref({
  characterId,
  search,
}: {
  characterId: string;
  search: URLSearchParams;
}): Nullable<string> {
  if (!search.has(CHARACTER_DETAILS_PARAMS.view)) return null;
  const next = new URLSearchParams(search);
  next.delete(CHARACTER_DETAILS_PARAMS.view);
  return characterEditPathOf({ characterId, search: next });
}

function moveLegacyBook({ bookId, search, tab }: LegacyBookMove) {
  switch (tab) {
    case "facts":
      search.delete(CHARACTER_DETAILS_PARAMS.bookId);
      search.set(CHARACTER_DETAILS_PARAMS.factBookId, bookId);
      return;
    case "notes":
      search.delete(CHARACTER_DETAILS_PARAMS.bookId);
      search.set(CHARACTER_DETAILS_PARAMS.noteBook, bookId);
      if (!search.has(CHARACTER_DETAILS_PARAMS.noteSort)) {
        search.set(CHARACTER_DETAILS_PARAMS.noteSort, LEGACY_NOTES_BOOK_SORT);
      }
      return;
    case "overview":
      search.set(CHARACTER_DETAILS_PARAMS.tab, "books");
      return;
    case "relationships":
      search.delete(CHARACTER_DETAILS_PARAMS.bookId);
      search.set(CHARACTER_DETAILS_PARAMS.relContext, bookId);
      return;
    default:
      assertNever(tab);
  }
}
