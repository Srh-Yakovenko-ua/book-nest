import type { BookDetailsView, CustomListDetail } from "@app/shared";
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";

import { listKeys } from "@/features/lists/api/list-keys";
import { matchesAnyKeyPrefix } from "@/lib/query-keys";

import type { LibraryBooksPage } from "./use-books";

import { bookKeys, matchesBookDetail } from "./book-keys";

export type BookFavorite = { id: string; isFavorite: boolean };

type FavoriteView = {
  read: () => boolean | undefined;
  write: (isFavorite: boolean) => void;
};

type PatchedFavoriteView = { previous: boolean; view: FavoriteView };

const matchesFavoriteCollections = matchesAnyKeyPrefix(bookKeys.lists, listKeys.details);

export function cancelBookFavoriteReads(queryClient: QueryClient, bookId: string): Promise<void> {
  const matchesDetail = matchesBookDetail(bookId);

  return queryClient.cancelQueries({
    predicate: (query) => matchesDetail(query) || matchesFavoriteCollections(query),
  });
}

export function patchBookFavorite(
  queryClient: QueryClient,
  { id, isFavorite }: BookFavorite,
): PatchedFavoriteView[] {
  return favoriteViewsOf(queryClient, id).flatMap((view) => {
    const previous = view.read();
    if (previous === undefined || previous === isFavorite) return [];
    view.write(isFavorite);
    return [{ previous, view }];
  });
}

export function revertBookFavorite(patched: readonly PatchedFavoriteView[]): void {
  for (const { previous, view } of patched) {
    if (view.read() === !previous) view.write(previous);
  }
}

function detailFavoriteView(queryClient: QueryClient, id: string): FavoriteView {
  const queryKey = bookKeys.detail(id);

  return {
    read: () => queryClient.getQueryData<BookDetailsView>(queryKey)?.isFavorite,
    write: (isFavorite: boolean) => {
      queryClient.setQueryData<BookDetailsView>(
        queryKey,
        (book) => (book === undefined ? book : { ...book, isFavorite }),
        keepReadTime(queryClient, queryKey),
      );
    },
  };
}

function favoriteViewsOf(queryClient: QueryClient, id: string): FavoriteView[] {
  return [
    detailFavoriteView(queryClient, id),
    ...libraryFavoriteViews(queryClient, id),
    ...listFavoriteViews(queryClient, id),
  ];
}

function keepReadTime(queryClient: QueryClient, queryKey: QueryKey) {
  return { updatedAt: queryClient.getQueryState(queryKey)?.dataUpdatedAt };
}

function libraryFavoriteViews(queryClient: QueryClient, id: string): FavoriteView[] {
  return queryClient
    .getQueriesData<InfiniteData<LibraryBooksPage>>({ queryKey: bookKeys.lists })
    .map(([queryKey]) => ({
      read: () =>
        queryClient
          .getQueryData<InfiniteData<LibraryBooksPage>>(queryKey)
          ?.pages.flatMap((page) => page.items)
          .find((book) => book.id === id)?.isFavorite,
      write: (isFavorite: boolean) => {
        queryClient.setQueryData<InfiniteData<LibraryBooksPage>>(
          queryKey,
          (data) =>
            data === undefined
              ? data
              : {
                  ...data,
                  pages: data.pages.map((page) => ({
                    ...page,
                    items: withFavorite(page.items, { id, isFavorite }),
                  })),
                },
          keepReadTime(queryClient, queryKey),
        );
      },
    }));
}

function listFavoriteViews(queryClient: QueryClient, id: string): FavoriteView[] {
  return queryClient
    .getQueriesData<InfiniteData<CustomListDetail>>({ queryKey: listKeys.details })
    .map(([queryKey]) => ({
      read: () =>
        queryClient
          .getQueryData<InfiniteData<CustomListDetail>>(queryKey)
          ?.pages.flatMap((page) => page.books.items)
          .find((book) => book.id === id)?.isFavorite,
      write: (isFavorite: boolean) => {
        queryClient.setQueryData<InfiniteData<CustomListDetail>>(
          queryKey,
          (data) =>
            data === undefined
              ? data
              : {
                  ...data,
                  pages: data.pages.map((page) => ({
                    ...page,
                    books: {
                      ...page.books,
                      items: withFavorite(page.books.items, { id, isFavorite }),
                    },
                  })),
                },
          keepReadTime(queryClient, queryKey),
        );
      },
    }));
}

function withFavorite<TBook extends BookFavorite>(
  books: readonly TBook[],
  { id, isFavorite }: BookFavorite,
): TBook[] {
  return books.map((book) => (book.id === id ? { ...book, isFavorite } : book));
}
