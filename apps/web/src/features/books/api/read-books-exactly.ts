import type { BookView } from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";

import { HTTP_STATUS } from "@/lib/api-errors";
import { ApiError } from "@/lib/http-client";

import { bookQueryOptions } from "./use-book";

export type ExactBookRead =
  { book: BookView; id: string; kind: "found" } | { id: string; kind: "failed" | "missing" };

export const EXACT_READS = { concurrency: 4, roundMax: 24 } as const;

const MISSING_STATUSES: ReadonlySet<number> = new Set([
  HTTP_STATUS.forbidden,
  HTTP_STATUS.notFound,
]);

export async function readBooksExactly({
  bookIds,
  queryClient,
}: {
  bookIds: readonly string[];
  queryClient: QueryClient;
}): Promise<ExactBookRead[]> {
  const waiting = bookIds.slice(0, EXACT_READS.roundMax);
  const reads: ExactBookRead[] = [];

  async function readNext(): Promise<void> {
    const id = waiting.shift();
    if (id === undefined) return;
    reads.push(await readBook({ id, queryClient }));
    return readNext();
  }

  await Promise.all(Array.from({ length: EXACT_READS.concurrency }, readNext));
  return reads;
}

async function readBook({
  id,
  queryClient,
}: {
  id: string;
  queryClient: QueryClient;
}): Promise<ExactBookRead> {
  try {
    const book = await queryClient.fetchQuery({
      ...bookQueryOptions(id),
      retry: false,
      staleTime: 0,
    });
    return { book, id, kind: "found" };
  } catch (error) {
    const isMissing = error instanceof ApiError && MISSING_STATUSES.has(error.status);
    return { id, kind: isMissing ? "missing" : "failed" };
  }
}
