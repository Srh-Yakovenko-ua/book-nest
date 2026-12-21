import type { BookDetailsView, Nullable } from "@app/shared";

import { BookDetailsViewSchema } from "@app/shared";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";

import { RetiredEntityError } from "@/lib/retired-entity-error";
import { booksControllerGetById } from "@/shared/api/generated/endpoints/books/books";

import { bookKeys } from "./book-keys";

type UseBookOptions = {
  enabled?: boolean;
  refetchOnMount?: "always";
};

export function bookQueryOptions(id: string) {
  return queryOptions({
    queryFn: async ({ signal }): Promise<BookDetailsView> => {
      const response = await booksControllerGetById(id, { signal });
      return BookDetailsViewSchema.parse(response);
    },
    queryKey: bookKeys.detail(id),
  });
}

export function useBook(id: string, options: UseBookOptions = {}) {
  return useQuery({
    ...bookQueryOptions(id),
    enabled: options.enabled ?? true,
    refetchOnWindowFocus: ({ state }) => !(state.error instanceof RetiredEntityError),
    ...(options.refetchOnMount === undefined ? {} : { refetchOnMount: options.refetchOnMount }),
  });
}

export function useBookPagesCount(bookId: Nullable<string>): Nullable<number> {
  const { data } = useQuery({
    ...bookQueryOptions(bookId ?? ""),
    enabled: bookId !== null,
    select: (book) => book.pagesCount,
  });
  return data ?? null;
}

export function useReadFreshBook() {
  const queryClient = useQueryClient();

  return (id: string): Promise<BookDetailsView> =>
    queryClient.fetchQuery({ ...bookQueryOptions(id), staleTime: 0 });
}
