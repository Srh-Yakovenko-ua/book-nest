import type { BookCharacterView } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { CharacterNotesBookContext } from "./character-book-context";
import type { CharacterBooksTabView } from "./character-books-tab";
import type { CharacterDetailsTab, CharacterScopedTab } from "./character-routes";

export type CharacterRailScope =
  { appearance: BookCharacterView; kind: "book" } | { kind: "global" };

export type CharacterRailScopeResolution = CharacterRailScope | { kind: "unavailable" };

export function resolveCharacterRailScope({
  booksView,
  contexts,
  tab,
}: {
  booksView: CharacterBooksTabView;
  contexts: Record<CharacterScopedTab, CharacterNotesBookContext>;
  tab: CharacterDetailsTab;
}): CharacterRailScopeResolution {
  switch (tab) {
    case "books":
      return booksViewScopeOf(booksView);
    case "facts":
    case "notes":
    case "relationships":
      return contextScopeOf(contexts[tab]);
    case "overview":
      return { kind: "global" };
    default:
      return assertNever(tab);
  }
}

function booksViewScopeOf(view: CharacterBooksTabView): CharacterRailScopeResolution {
  switch (view.kind) {
    case "detail":
      return { appearance: view.appearance, kind: "book" };
    case "empty":
    case "list":
      return { kind: "global" };
    case "missing":
      return { kind: "unavailable" };
    default:
      return assertNever(view);
  }
}

function contextScopeOf(context: CharacterNotesBookContext): CharacterRailScopeResolution {
  switch (context.kind) {
    case "book":
      return { appearance: context.appearance, kind: "book" };
    case "global":
    case "subset":
    case "unlinked":
      return { kind: "global" };
    case "unavailable":
      return { kind: "unavailable" };
    default:
      return assertNever(context);
  }
}
