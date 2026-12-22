import type { BookView, CreateBookInput } from "@app/shared";

import { BookViewSchema, LIBRARY_SEARCH_MAX, PaginatedBooksSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import {
  booksControllerCreate,
  booksControllerList,
} from "@/shared/api/generated/endpoints/books/books";

import { bookChangeEffects } from "./book-change-effects";
import { bookWriteKeys } from "./book-write-keys";

const CREATED_BOOK_CHECK = {
  pageNumber: 1,
  pageSize: 5,
  sort: "created_desc",
} as const;

export function useCheckCreatedBook() {
  return useMutation({
    mutationFn: async (title: string): Promise<BookView[]> => {
      const q = title.trim().slice(0, LIBRARY_SEARCH_MAX);
      const response = await booksControllerList({ ...CREATED_BOOK_CHECK, q });
      return PaginatedBooksSchema.parse(response).items;
    },
  });
}

export function useCreateBook() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateBookInput): Promise<BookView> => {
      const response = await booksControllerCreate(input);
      return BookViewSchema.parse(response);
    },
    mutationKey: bookWriteKeys.all,
    onError: (error) => {
      if (classifyMutationError(error).kind === "rejected") return;
      void bookChangeEffects.booksChanged(queryClient, { changes: ["created"] });
    },
    onSuccess: () => {
      void bookChangeEffects.booksChanged(queryClient, { changes: ["created"] });
    },
  });
}
