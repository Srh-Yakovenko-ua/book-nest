import { ReadingHistoryViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import type { BookReadingControllerGetReadingHistoryParams } from "@/shared/api/generated/model/bookReadingControllerGetReadingHistoryParams";

import { bookReadingControllerGetReadingHistory } from "@/shared/api/generated/endpoints/books/books";

import { bookKeys } from "./book-keys";

export function useReadingHistory(
  bookId: string,
  params: BookReadingControllerGetReadingHistoryParams,
  options?: { enabled?: boolean },
) {
  const [bookScope] = bookKeys.readingHistoryScope(bookId);

  return useQuery({
    enabled: options?.enabled ?? true,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[0] === bookScope ? previousData : undefined,
    queryFn: async () =>
      ReadingHistoryViewSchema.parse(await bookReadingControllerGetReadingHistory(bookId, params)),
    queryKey: bookKeys.readingHistory(bookId, params),
  });
}
