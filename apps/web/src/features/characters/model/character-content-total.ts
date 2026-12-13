import type {
  CharacterBookExploreSummaryView,
  CharacterExploreSummaryView,
  Nullable,
} from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { CharacterNotesBookContext } from "./character-book-context";
import type { CharacterScopedTab } from "./character-routes";

import { exploreSummaryOfBook } from "./character-explore-summary";

const BOOK_CONTENT_TOTALS = {
  facts: (book) => book.factsCount,
  notes: (book) => book.notesCount,
  relationships: (book) => book.relationships.relationshipCount,
} satisfies Record<CharacterScopedTab, (book: CharacterBookExploreSummaryView) => number>;

export function bookContentTotalOf({
  book,
  tab,
}: {
  book: CharacterBookExploreSummaryView;
  tab: CharacterScopedTab;
}): number {
  return BOOK_CONTENT_TOTALS[tab](book);
}

export function unfilteredTotalOf({
  context,
  globalTotal,
  summary,
  tab,
}: {
  context: CharacterNotesBookContext;
  globalTotal: Nullable<number>;
  summary: CharacterExploreSummaryView | undefined;
  tab: CharacterScopedTab;
}): Nullable<number> {
  switch (context.kind) {
    case "book": {
      if (summary === undefined) return null;
      const book = exploreSummaryOfBook({ bookId: context.appearance.bookId, summary });
      return book === null ? null : bookContentTotalOf({ book, tab });
    }
    case "global":
      return globalTotal;
    case "subset":
    case "unavailable":
    case "unlinked":
      return null;
    default:
      return assertNever(context);
  }
}
