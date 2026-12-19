import type { BulkActionResult, BulkOwnershipTarget, Nullable, ReadingStatus } from "@app/shared";

import type { ListDraft } from "./book-organization-fields";
import type { ReadingIntent } from "./book-reading-action";

export type BookActionTarget = BulkTarget | SingleTarget;

export type BookDialogRequest = {
  action: PendingBookAction;
  opener: Nullable<HTMLElement>;
};

export type LibraryActions = {
  isBookPending: (bookId: string) => boolean;
  onAddTags: (input: { bookIds: readonly string[]; tags: string[] }) => Promise<BulkActionResult>;
  onAddToList: (input: {
    bookIds: readonly string[];
    listIds: string[];
    newLists: ListDraft[];
  }) => Promise<BulkActionResult>;
  onAddToQueue: (bookIds: readonly string[]) => Promise<BulkActionResult>;
  onChangeOwnership: (input: {
    bookIds: readonly string[];
    ownershipStatus: BulkOwnershipTarget;
  }) => Promise<BulkActionResult>;
  onChangeReadingStatus: (input: {
    bookIds: readonly string[];
    readingStatus: ReadingStatus;
  }) => Promise<BulkActionResult>;
  onDelete: (bookIds: readonly string[]) => Promise<BulkActionResult>;
  onEdit: (bookId: string) => void;
  onRemoveFromQueue: (bookId: string) => Promise<boolean>;
  onSetFavorite: (input: {
    bookIds: readonly string[];
    isFavorite: boolean;
  }) => Promise<BulkActionResult>;
  onToggleFavorite: (input: { id: string; isFavorite: boolean }) => void;
};

export type PendingBookAction =
  | { intent: "editStatus"; target: BookActionTarget; type: "reading" }
  | { intent: ReadingIntent; target: SingleTarget; type: "reading" }
  | { target: BookActionTarget; type: TargetedBookActionType }
  | { target: SingleTarget; type: "queue" | "queueRemoval" };

export type SingleTarget = {
  bookId: string;
  kind: "single";
  origin: BookActionOrigin;
  title: string;
};

export type TargetedBookActionType = "delete" | "list" | "ownership" | "tags";

type BookActionOrigin =
  | { bookId: string; kind: "queue-item" }
  | { kind: "catalog" | "details" | "favorite" | "home" | "selection" }
  | { kind: "list"; listId: string }
  | { kind: "series"; seriesId: string };

type BulkActionOutcome = "all" | "none" | "partial";

type BulkTarget = { bookIds: readonly string[]; kind: "bulk"; origin: "library-selection" };

type TargetBook = { id: string; title: string };

export function bulkActionOutcome({
  requested,
  result,
}: {
  requested: number;
  result: BulkActionResult;
}): BulkActionOutcome {
  if (result.affected === 0) return "none";
  if (result.affected < requested) return "partial";
  return "all";
}

export function isSelectionTarget(target: BookActionTarget): boolean {
  return target.kind === "bulk" || target.origin.kind === "selection";
}

export function targetBookIds(target: BookActionTarget): readonly string[] {
  return target.kind === "single" ? [target.bookId] : target.bookIds;
}

export function toBookActionTarget(books: readonly TargetBook[]): Nullable<BookActionTarget> {
  const uniqueBooks = [...new Map(books.map((book) => [book.id, book] as const)).values()];
  const [firstBook] = uniqueBooks;
  if (firstBook === undefined) return null;
  if (uniqueBooks.length === 1) {
    return {
      bookId: firstBook.id,
      kind: "single",
      origin: { kind: "selection" },
      title: firstBook.title,
    };
  }
  return {
    bookIds: uniqueBooks.map((book) => book.id),
    kind: "bulk",
    origin: "library-selection",
  };
}
