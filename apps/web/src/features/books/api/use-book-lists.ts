import type { BookListsView, NewListInput } from "@app/shared";

import { BookListsViewSchema } from "@app/shared";
import {
  partialMatchKey,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { listKeys } from "@/features/lists/api/list-keys";
import {
  bookListsControllerGetLists,
  bookListsControllerSetLists,
} from "@/shared/api/generated/endpoints/books/books";

import { bookChangeEffects } from "./book-change-effects";
import { bookKeys } from "./book-keys";
import { refuseConflictingWrite } from "./book-write-conflicts";

export function useBookLists(bookId: string, { enabled }: { enabled: boolean }) {
  return useQuery({ ...bookListsQueryOptions(bookId), enabled });
}

export function useBookListsSync(bookId: string) {
  const queryClient = useQueryClient();
  const listsKey = bookListsKey(bookId);

  return (saved: BookListsView) => {
    queryClient.setQueryData(listsKey, saved);
    void bookChangeEffects.booksChanged(queryClient, {
      changes: ["listed"],
      keep: [({ queryKey }) => partialMatchKey(queryKey, listsKey)],
    });
  };
}

export function useReadFreshBookLists() {
  const queryClient = useQueryClient();

  return (bookId: string): Promise<BookListsView> =>
    queryClient.fetchQuery({ ...bookListsQueryOptions(bookId), staleTime: 0 });
}

export function useSetBookLists(bookId: string) {
  const sync = useBookListsSync(bookId);

  return useMutation({
    mutationFn: async (input: {
      listIds: string[];
      newLists: NewListInput[];
    }): Promise<BookListsView> =>
      BookListsViewSchema.parse(await bookListsControllerSetLists(bookId, input)),
    mutationKey: [...listKeys.memberships, bookId],
    onMutate: refuseConflictingWrite,
    onSuccess: sync,
  });
}

function bookListsKey(bookId: string) {
  return [...bookKeys.detail(bookId), "lists"] as const;
}

function bookListsQueryOptions(bookId: string) {
  return queryOptions({
    queryFn: async ({ signal }): Promise<BookListsView> =>
      BookListsViewSchema.parse(await bookListsControllerGetLists(bookId, { signal })),
    queryKey: bookListsKey(bookId),
  });
}
