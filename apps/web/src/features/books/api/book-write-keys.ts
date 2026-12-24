import type { Mutation, QueryClient } from "@tanstack/react-query";

import { hashKey } from "@tanstack/react-query";
import { z } from "zod";

import { BOOKS_ROOT } from "./book-keys";

const BOOK_WRITES = [BOOKS_ROOT, "write"] as const;

const BOOK_EDITS = [...BOOK_WRITES, "edit"] as const;

const WrittenBookIdsSchema = z.union([
  z.string().transform((id) => [id]),
  z.array(z.string()),
  z.object({ id: z.string() }).transform(({ id }) => [id]),
  z.object({ bookId: z.string() }).transform(({ bookId }) => [bookId]),
  z.object({ bookIds: z.array(z.string()) }).transform(({ bookIds }) => bookIds),
]);

export const bookWriteKeys = {
  all: BOOK_WRITES,
  edit: (bookId: string) => [...BOOK_EDITS, bookId] as const,
  favorite: [...BOOK_WRITES, "favorite"] as const,
  presence: [BOOKS_ROOT, "presence", "write"] as const,
};

export function isWriteOfBook({ options, state }: Mutation, bookId: string): boolean {
  const { mutationKey } = options;
  return (
    writtenBookIds(state.variables).includes(bookId) ||
    (mutationKey !== undefined && hashKey(mutationKey) === hashKey(bookWriteKeys.edit(bookId)))
  );
}

export function pendingBookWrites(
  queryClient: QueryClient,
  {
    bookId,
    mutationKey = bookWriteKeys.all,
  }: { bookId: string; mutationKey?: typeof bookWriteKeys.all | typeof bookWriteKeys.favorite },
): Mutation[] {
  return queryClient.getMutationCache().findAll({
    mutationKey,
    predicate: (mutation) => isWriteOfBook(mutation, bookId),
    status: "pending",
  });
}

function writtenBookIds(variables: unknown): readonly string[] {
  const parsed = WrittenBookIdsSchema.safeParse(variables);
  return parsed.success ? parsed.data : [];
}
