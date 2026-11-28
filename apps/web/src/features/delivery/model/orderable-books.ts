import type { LibraryListParams } from "@/features/books/model/library-query";

import { BooksControllerListOwnerItem } from "@/shared/api/generated/model";

export const ORDERABLE_BOOKS_FILTER = {
  hasActiveOrder: "false",
  owner: [
    BooksControllerListOwnerItem.none,
    BooksControllerListOwnerItem.want_to_buy,
    BooksControllerListOwnerItem.in_transit,
  ],
} satisfies Partial<LibraryListParams>;
