import type {
  CharacterBookExploreSummaryView,
  CharacterExploreSummaryView,
  Nullable,
} from "@app/shared";

export function exploreSummaryOfBook({
  bookId,
  summary,
}: {
  bookId: string;
  summary: CharacterExploreSummaryView;
}): Nullable<CharacterBookExploreSummaryView> {
  return summary.books.find((book) => book.bookId === bookId) ?? null;
}
