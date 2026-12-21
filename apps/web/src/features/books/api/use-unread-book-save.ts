import type { MutationKey } from "@tanstack/react-query";

import { BulkActionResultSchema } from "@app/shared";

import type { ReadOutcome } from "@/hooks/use-unread-save";

import { useUnreadSave } from "@/hooks/use-unread-save";

import { bookWriteKeys, isWriteOfBook } from "./book-write-keys";
import { queueWriteKeys } from "./reading-queue-write-keys";

const BOOK_MUTATION_KEYS = [bookWriteKeys.all, queueWriteKeys.all] as const;

export function useUnreadBookSave({
  bookId,
  mutationKeys = [],
  read,
}: {
  bookId?: string;
  mutationKeys?: readonly MutationKey[];
  read: ReadOutcome;
}): boolean {
  return useUnreadSave({
    isOwnSave: (mutation) =>
      hasChanged(mutation.state.data, bookId) &&
      (bookId === undefined || isWriteOfBook(mutation, bookId)),
    mutationKeys: [...BOOK_MUTATION_KEYS, ...mutationKeys],
    read,
  });
}

function hasChanged(result: unknown, bookId?: string): boolean {
  const bulkResult = BulkActionResultSchema.safeParse(result);
  if (!bulkResult.success) return true;
  const { affected, items } = bulkResult.data;
  if (bookId === undefined || items === undefined) return affected > 0;
  return items.some((item) => item.bookId === bookId && item.outcome === "succeeded");
}
