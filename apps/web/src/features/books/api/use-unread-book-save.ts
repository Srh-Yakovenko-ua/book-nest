import type { Mutation, MutationKey } from "@tanstack/react-query";

import { ApplySeriesOrderFixResponseSchema, BulkActionResultSchema } from "@app/shared";
import { matchMutation } from "@tanstack/react-query";
import { z } from "zod";

import type { ReadOutcome } from "@/hooks/use-unread-save";

import { useUnreadSave } from "@/hooks/use-unread-save";

import { bookWriteKeys, isWriteOfBook } from "./book-write-keys";
import { queueWriteKeys } from "./reading-queue-write-keys";

const BOOK_MUTATION_KEYS = [bookWriteKeys.all, queueWriteKeys.all] as const;

const BookInSeriesSchema = z.object({ series: z.object({ id: z.string() }) });

type ShownSeries = { bookIds: readonly string[]; id: string };

export function useUnreadBookSave({
  bookId,
  mutationKeys = [],
  read,
  series,
}: {
  bookId?: string;
  mutationKeys?: readonly MutationKey[];
  read: ReadOutcome;
  series?: ShownSeries;
}): boolean {
  return useUnreadSave({
    isOwnSave: (mutation) => {
      if (series !== undefined) return hasChangedSeries(mutation, series);
      if (bookId !== undefined) return hasChangedBook(mutation, bookId);
      return hasChanged(mutation.state.data);
    },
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

function hasChangedBook(mutation: Mutation, bookId: string): boolean {
  return isWriteOfBook(mutation, bookId) && hasChanged(mutation.state.data, bookId);
}

function hasChangedSeries(mutation: Mutation, { bookIds, id }: ShownSeries): boolean {
  if (matchMutation({ mutationKey: queueWriteKeys.reorder }, mutation)) return false;
  const { data } = mutation.state;
  const savedBook = BookInSeriesSchema.safeParse(data);
  if (savedBook.success && savedBook.data.series.id === id) return true;
  const queueFix = ApplySeriesOrderFixResponseSchema.safeParse(data);
  const queuedIds = queueFix.success ? queueFix.data.addedBookIds : [];
  return bookIds.some((bookId) => queuedIds.includes(bookId) || hasChangedBook(mutation, bookId));
}
