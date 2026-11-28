import type { CollectionPresence } from "@/lib/collection-presence";

import { useLibraryBooks } from "@/features/books/api/use-books";
import { libraryListParams } from "@/features/books/model/library-query";
import { toCollectionPresence } from "@/lib/collection-presence";

import { ORDERABLE_BOOKS_FILTER } from "../model/orderable-books";

const ORDERABLE_BOOKS_PROBE = { pageSize: 1 } as const;

export function useOrderableBooksPresence(): CollectionPresence {
  const orderableBooks = useLibraryBooks(
    libraryListParams({ ...ORDERABLE_BOOKS_FILTER, pageSize: ORDERABLE_BOOKS_PROBE.pageSize }),
  );
  return toCollectionPresence({
    query: orderableBooks,
    total: (data) => data.pages[0]?.totalCount ?? 0,
  });
}
