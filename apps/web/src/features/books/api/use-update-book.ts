import type { BookDetailsView, BookView, UpdateBookInput } from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";

import { BookViewSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { classifyMutationError } from "@/lib/api-errors";
import { assertCurrentSession, captureSession } from "@/lib/auth-bridge";
import { booksControllerUpdate } from "@/shared/api/generated/endpoints/books/books";

import type { GuardedBookEdit } from "../model/book-edit-patch";
import type { BookChange } from "./book-change-families";

import { isBookEditConflict, outdatedBookEdit } from "../model/book-edit-conflict";
import { expectedBookEdit } from "../model/book-edit-patch";
import { bookChangeEffects } from "./book-change-effects";
import { refuseConflictingWrite } from "./book-write-conflicts";
import { bookWriteKeys } from "./book-write-keys";
import { bookQueryOptions } from "./use-book";

const MISSING_GUARD_MESSAGE = "The book details carry no edit guard for this change";

const SERIES_PLACEMENT_FIELDS = [
  "bookType",
  "newSeries",
  "partNumber",
  "seriesId",
] as const satisfies readonly (keyof UpdateBookInput)[];

const TITLE_EDIT_FIELDS: ReadonlySet<string> = new Set<keyof GuardedBookEdit>([
  "expectedEdit",
  "title",
]);

export function useBookEditSync() {
  const queryClient = useQueryClient();

  return (input: UpdateBookInput) => applyBookEditEffects({ input, queryClient });
}

export function useFreshBookEdit({
  id,
  isAsShown,
}: {
  id: string;
  isAsShown: (book: BookDetailsView) => boolean;
}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateBookInput) => {
      const scope = captureSession();
      const details = await queryClient
        .fetchQuery({ ...bookQueryOptions(id), staleTime: 0 })
        .finally(() => assertCurrentSession(scope));
      if (!isAsShown(details)) throw outdatedBookEdit();
      const expectedEdit = expectedBookEdit({ guard: details.editGuard, input });
      if (expectedEdit === null) throw new Error(MISSING_GUARD_MESSAGE);
      return updateBook({ id, input: { ...input, expectedEdit } });
    },
    mutationKey: bookWriteKeys.edit(id),
    onError: (error, input) => {
      if (isBookEditConflict(error)) {
        void bookChangeEffects.booksChanged(queryClient, { changes: ["edited"] });
        return;
      }
      settleFailedEdit({ error, id, input, queryClient });
    },
    onMutate: refuseConflictingWrite,
    onSuccess: (_book, input) => applyBookEditEffects({ input, queryClient }),
  });
}

export function useUpdateBook(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: GuardedBookEdit) => updateBook({ id, input }),
    mutationKey: bookWriteKeys.edit(id),
    onError: (error, input) => settleFailedEdit({ error, id, input, queryClient }),
    onMutate: refuseConflictingWrite,
    onSuccess: (_book, input) => applyBookEditEffects({ input, queryClient }),
  });
}

function applyBookEditEffects({
  input,
  queryClient,
}: {
  input: UpdateBookInput;
  queryClient: QueryClient;
}): void {
  const changes: BookChange[] = [isTitleOnlyEdit(input) ? "retitled" : "edited"];
  if (input.tags !== undefined) changes.push("tagged");
  if (input.readingStatus !== undefined || input.readingProgress !== undefined) {
    changes.push("readingChanged");
  }
  if (SERIES_PLACEMENT_FIELDS.some((field) => input[field] !== undefined)) {
    changes.push("seriesPlacementChanged");
  }
  void bookChangeEffects.booksChanged(queryClient, { changes });
}

function isTitleOnlyEdit(input: UpdateBookInput): boolean {
  if (input.title === undefined) return false;
  return Object.entries(input).every(
    ([field, value]) => value === undefined || TITLE_EDIT_FIELDS.has(field),
  );
}

function settleFailedEdit({
  error,
  id,
  input,
  queryClient,
}: {
  error: unknown;
  id: string;
  input: UpdateBookInput;
  queryClient: QueryClient;
}): void {
  if (classifyMutationError(error).kind === "unknown") {
    applyBookEditEffects({ input, queryClient });
    return;
  }
  void bookChangeEffects.bookWriteFailed(queryClient, { bookId: id });
}

async function updateBook({
  id,
  input,
}: {
  id: string;
  input: GuardedBookEdit;
}): Promise<BookView> {
  return BookViewSchema.parse(await booksControllerUpdate(id, input));
}
