import type { BookStoreLinksView } from "@app/shared";

import { BookStoreLinksViewSchema } from "@app/shared";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";

import { bookStoreLinkControllerGetBookStoreLinks } from "@/shared/api/generated/endpoints/books/books";

import { storeLinkKeys } from "./store-link-keys";

export function useBookStoreLinks(bookId: string) {
  return useQuery(bookStoreLinksQueryOptions(bookId));
}

export function useReadFreshStoreLinks() {
  const queryClient = useQueryClient();

  return (bookId: string): Promise<BookStoreLinksView> =>
    queryClient.fetchQuery({ ...bookStoreLinksQueryOptions(bookId), staleTime: 0 });
}

function bookStoreLinksQueryOptions(bookId: string) {
  return queryOptions({
    queryFn: async ({ signal }): Promise<BookStoreLinksView> =>
      BookStoreLinksViewSchema.parse(
        await bookStoreLinkControllerGetBookStoreLinks(bookId, { signal }),
      ),
    queryKey: storeLinkKeys.forBook(bookId),
  });
}
