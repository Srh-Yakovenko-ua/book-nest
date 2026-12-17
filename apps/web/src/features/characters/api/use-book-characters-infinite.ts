import { PaginatedBookCharacterRosterSchema } from "@app/shared";
import { type DefaultError, type InfiniteData, useInfiniteQuery } from "@tanstack/react-query";

import type { BookCharactersControllerListParams } from "@/shared/api/generated/model";

import { bookCharactersControllerList } from "@/shared/api/generated/endpoints/characters/characters";

import type { BookCharactersPage } from "./use-book-characters";

import { characterKeys } from "./character-keys";

type BookRosterInfiniteKey = ReturnType<typeof characterKeys.bookRosterInfinite>;

export function useBookCharactersInfinite(
  bookId: string,
  params: BookCharactersControllerListParams,
) {
  const queryKey = characterKeys.bookRosterInfinite(bookId, params);

  return useInfiniteQuery<
    BookCharactersPage,
    DefaultError,
    InfiniteData<BookCharactersPage, number>,
    BookRosterInfiniteKey,
    number
  >({
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: (previousData, previousQuery) =>
      previousQuery !== undefined &&
      sharesRosterReadScope({ next: queryKey, previous: previousQuery.queryKey })
        ? previousData
        : undefined,
    queryFn: async ({ pageParam, signal }) =>
      PaginatedBookCharacterRosterSchema.parse(
        await bookCharactersControllerList(
          bookId,
          { ...params, pageNumber: pageParam },
          { signal },
        ),
      ),
    queryKey,
  });
}

function sharesRosterReadScope({
  next,
  previous,
}: {
  next: BookRosterInfiniteKey;
  previous: BookRosterInfiniteKey;
}): boolean {
  const [, , previousBookId, , previousParams] = previous;
  const [, , nextBookId, , nextParams] = next;
  return previousBookId === nextBookId && previousParams.contextBookId === nextParams.contextBookId;
}
