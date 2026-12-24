import type {
  AddBooksToListInput,
  AddBooksToListResult,
  CustomListDetail,
  MoveListBookDirection,
  RemoveBooksFromListResult,
  ReturnBooksToListResult,
  ReturnBookToListItem,
} from "@app/shared";
import type { InfiniteData, MutationMeta, QueryClient, QueryKey } from "@tanstack/react-query";

import {
  AddBooksToListResultSchema,
  RemoveBooksFromListResultSchema,
  ReturnBooksToListResultSchema,
} from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { BULK_WRITE, refuseConflictingWrite } from "@/features/books/api/book-write-conflicts";
import { HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { assertCurrentSession, captureSession } from "@/lib/auth-bridge";
import {
  listMembershipControllerAddBooks,
  listMembershipControllerMoveBook,
  listMembershipControllerRemoveBooks,
  listMembershipControllerReturnBooks,
} from "@/shared/api/generated/endpoints/lists/lists";

import { listKeys } from "./list-keys";
import { useListCacheInvalidation } from "./use-list-cache";

type ListMove = {
  bookId: string;
  direction: MoveListBookDirection;
};

type MovedListView = {
  arranged: InfiniteData<CustomListDetail> | undefined;
  confirmed: InfiniteData<CustomListDetail>;
  queryKey: QueryKey;
};

export function useAddBooksToList(listId: string) {
  const cache = useListCacheInvalidation(listId);

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async (input: AddBooksToListInput): Promise<AddBooksToListResult> =>
      AddBooksToListResultSchema.parse(await listMembershipControllerAddBooks(listId, input)),
    mutationKey: listKeys.membership(listId),
    onMutate: refuseConflictingWrite,
    onSuccess: cache.booksChanged,
  });
}

export function useMoveListBook(listId: string) {
  const cache = useListCacheInvalidation(listId);
  const queryClient = useQueryClient();

  return useMutation<unknown, Error, ListMove, readonly MovedListView[]>({
    mutationFn: ({ bookId, direction }) =>
      listMembershipControllerMoveBook(listId, bookId, { direction, kind: "step" }),
    mutationKey: listKeys.move(listId),
    onError: (_error, _move, movedViews) => {
      if (hasOtherPendingMove(queryClient, listId)) return;
      for (const { arranged, confirmed, queryKey } of movedViews ?? []) {
        const view = queryClient.getQueryState<InfiniteData<CustomListDetail>>(queryKey);
        if (view?.data !== arranged || view?.isInvalidated !== false) continue;
        queryClient.setQueryData<InfiniteData<CustomListDetail>>(queryKey, confirmed);
      }
    },
    onMutate: async (move, context) => {
      refuseConflictingWrite(move, context);
      const scope = captureSession();
      await queryClient.cancelQueries({ queryKey: listKeys.detail(listId) });
      assertCurrentSession(scope);
      return arrangeListViews(queryClient, { listId, move });
    },
    onSettled: (_result, error) => {
      if (isApiErrorStatus(error, HTTP_STATUS.locked)) return;
      if (hasOtherPendingMove(queryClient, listId)) return;
      cache.positionChanged();
    },
  });
}

export function useMoveListBookToPosition(listId: string) {
  const cache = useListCacheInvalidation(listId);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ bookId, position }: { bookId: string; position: number }) =>
      listMembershipControllerMoveBook(listId, bookId, { kind: "index", position }),
    mutationKey: listKeys.move(listId),
    onMutate: refuseConflictingWrite,
    onSettled: (_result, error) => {
      if (isApiErrorStatus(error, HTTP_STATUS.locked)) return;
      if (hasOtherPendingMove(queryClient, listId)) return;
      cache.positionChanged();
    },
  });
}

export function useRemoveBooksFromList(listId: string, { meta }: { meta?: MutationMeta } = {}) {
  const cache = useListCacheInvalidation(listId);

  return useMutation({
    meta,
    mutationFn: async (bookIds: readonly string[]): Promise<RemoveBooksFromListResult> =>
      RemoveBooksFromListResultSchema.parse(
        await listMembershipControllerRemoveBooks(listId, { bookIds: [...bookIds] }),
      ),
    mutationKey: listKeys.membership(listId),
    onMutate: refuseConflictingWrite,
    onSettled: (_result, error) => {
      if (isApiErrorStatus(error, HTTP_STATUS.locked)) return;
      cache.booksChanged();
    },
  });
}

export function useReturnBooksToList(listId: string) {
  const cache = useListCacheInvalidation(listId);

  return useMutation({
    meta: BULK_WRITE,
    mutationFn: async (items: readonly ReturnBookToListItem[]): Promise<ReturnBooksToListResult> =>
      ReturnBooksToListResultSchema.parse(
        await listMembershipControllerReturnBooks(listId, { items: [...items] }),
      ),
    mutationKey: listKeys.membership(listId),
    onMutate: refuseConflictingWrite,
    onSettled: (_result, error) => {
      if (isApiErrorStatus(error, HTTP_STATUS.locked)) return;
      cache.booksChanged();
    },
  });
}

function arrangeListViews(
  queryClient: QueryClient,
  { listId, move }: { listId: string; move: ListMove },
): readonly MovedListView[] {
  const followsAnotherMove = hasOtherPendingMove(queryClient, listId);
  const views = queryClient.getQueriesData<InfiniteData<CustomListDetail>>({
    queryKey: listKeys.detail(listId),
  });
  const movedViews = views.flatMap(([queryKey, confirmed]): MovedListView[] => {
    if (confirmed === undefined) return [];
    const arranged = queryClient.setQueryData<InfiniteData<CustomListDetail>>(
      queryKey,
      moveBookInDetail(confirmed, move),
    );
    return [{ arranged, confirmed, queryKey }];
  });

  return followsAnotherMove ? [] : movedViews;
}

function hasOtherPendingMove(queryClient: QueryClient, listId: string): boolean {
  return queryClient.isMutating({ mutationKey: listKeys.move(listId) }) > 1;
}

function moveBookInDetail(
  data: InfiniteData<CustomListDetail>,
  { bookId, direction }: ListMove,
): InfiniteData<CustomListDetail> {
  const flat = data.pages.flatMap((page) => page.books.items);
  const index = flat.findIndex((book) => book.id === bookId);
  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (index === -1 || targetIndex < 0 || targetIndex >= flat.length) return data;

  const reordered = [...flat];
  const moved = reordered[index];
  const neighbor = reordered[targetIndex];
  if (moved === undefined || neighbor === undefined) return data;
  reordered[index] = { ...neighbor, position: moved.position };
  reordered[targetIndex] = { ...moved, position: neighbor.position };

  let cursor = 0;
  const pages = data.pages.map((page) => {
    const size = page.books.items.length;
    const items = reordered.slice(cursor, cursor + size);
    cursor += size;
    return { ...page, books: { ...page.books, items } };
  });

  return { ...data, pages };
}
