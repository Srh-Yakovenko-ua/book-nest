import type { ReadOutcome } from "@/hooks/use-unread-save";

import { isWriteOfBook } from "@/features/books/api/book-write-keys";
import { useUnreadSave } from "@/hooks/use-unread-save";

import { QUOTE_WRITES } from "./quote-keys";

export function useUnreadQuoteSave({
  bookId,
  read,
}: {
  bookId?: string;
  read: ReadOutcome;
}): boolean {
  return useUnreadSave({
    isOwnSave: (mutation) => bookId === undefined || isWriteOfBook(mutation, bookId),
    mutationKeys: [QUOTE_WRITES],
    read,
  });
}
