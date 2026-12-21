import type {
  AddToReadingQueueInput,
  BookView,
  Nullable,
  ReadingQueueItemView,
  ReadingQueueRemovedEntry,
  ReadingQueueSummaryView,
  ReadingQueueView,
} from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";

import {
  ReadingQueueRemovalViewSchema,
  ReadingQueueSummaryViewSchema,
  ReadingQueueViewSchema,
} from "@app/shared";
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { ReadingQueueControllerGetQueueParams } from "@/shared/api/generated/model";

import { resetRelationshipReaderViews } from "@/features/character-relationships/api/relationship-mutation-effects";
import { classifyMutationError, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import {
  readingQueueControllerAddToQueue,
  readingQueueControllerGetQueue,
  readingQueueControllerRemoveFromQueue,
  readingQueueControllerReorder,
  readingQueueControllerStartReading,
  readingQueueControllerSummary,
} from "@/shared/api/generated/endpoints/reading-queue/reading-queue";

import { queuePositionOf } from "../model/queue-placement";
import { bookChangeEffects } from "./book-change-effects";
import { matchesReadingQueueKey, readingQueueKeys } from "./reading-queue-keys";

type QueueRemoval = {
  removed: ReadingQueueRemovedEntry;
  view: ReadingQueueView;
};

type QueueReturn = {
  position: Nullable<number>;
  view: ReadingQueueView;
};

export function useAddToReadingQueue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: AddToReadingQueueInput) =>
      ReadingQueueViewSchema.parse(await readingQueueControllerAddToQueue(input)),
    onError: (error) => refreshQueueOnConflict(queryClient, error),
    onSuccess: (view) => applyReadingQueueView(queryClient, view),
  });
}

export function useReadingQueue(params?: ReadingQueueControllerGetQueueParams) {
  return useQuery({ ...readingQueueQueryOptions(params), placeholderData: keepPreviousData });
}

export function useReadingQueuePosition(book: Pick<BookView, "id" | "isInReadingQueue">) {
  const query = useQuery({ ...readingQueueQueryOptions(), enabled: book.isInReadingQueue });

  return query.data === undefined ? null : queuePositionOf({ bookId: book.id, view: query.data });
}

export function useReadingQueueSummary() {
  return useQuery({
    queryFn: async ({ signal }): Promise<ReadingQueueSummaryView> =>
      ReadingQueueSummaryViewSchema.parse(await readingQueueControllerSummary({ signal })),
    queryKey: readingQueueKeys.summary,
  });
}

export function useRemoveFromQueue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (bookId: string): Promise<QueueRemoval> => {
      const { removed, ...view } = ReadingQueueRemovalViewSchema.parse(
        await readingQueueControllerRemoveFromQueue(bookId),
      );
      return { removed, view };
    },
    onError: (error) => refreshQueueAfterUncertainWrite(queryClient, error),
    onSuccess: ({ view }) => applyReadingQueueView(queryClient, view),
  });
}

export function useReorderReadingQueue(params?: ReadingQueueControllerGetQueueParams) {
  const queryClient = useQueryClient();
  const queueKey = readingQueueKeys.queue(params);

  return useMutation<ReadingQueueView, Error, string[], { previous: ReadingQueueView | undefined }>(
    {
      mutationFn: async (order) =>
        ReadingQueueViewSchema.parse(await readingQueueControllerReorder({ order })),
      onError: (_error, _order, context) => {
        if (context?.previous !== undefined) {
          queryClient.setQueryData(queueKey, context.previous);
        }
        void queryClient.invalidateQueries({ predicate: matchesReadingQueueKey });
      },
      onMutate: async (order) => {
        await queryClient.cancelQueries({ queryKey: queueKey });
        const previous = queryClient.getQueryData<ReadingQueueView>(queueKey);
        if (previous !== undefined) {
          queryClient.setQueryData<ReadingQueueView>(queueKey, reorderQueueView(previous, order));
        }
        return { previous };
      },
      onSuccess: (view) => {
        void bookChangeEffects.readingQueueChanged(queryClient, {
          change: "queueReordered",
          view,
        });
      },
    },
  );
}

export function useReturnToReadingQueue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (removed: ReadingQueueRemovedEntry): Promise<QueueReturn> => {
      const view = ReadingQueueViewSchema.parse(
        await readingQueueControllerAddToQueue({
          bookId: removed.bookId,
          expectedGuardVersion: removed.guardVersion,
          placement: "specific",
          position: removed.previousPosition,
        }),
      );
      return { position: queuePositionOf({ bookId: removed.bookId, view }), view };
    },
    onError: (error) => refreshQueueAfterUncertainWrite(queryClient, error),
    onSuccess: ({ view }) => applyReadingQueueView(queryClient, view),
  });
}

export function useStartReadingFromQueue() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bookId, removeFromQueue }: { bookId: string; removeFromQueue: boolean }) =>
      ReadingQueueViewSchema.parse(
        await readingQueueControllerStartReading(bookId, { removeFromQueue }),
      ),
    onError: (error) => {
      if (!isApiErrorStatus(error, HTTP_STATUS.conflict)) return;
      void bookChangeEffects.readingQueueChanged(queryClient, { change: "statusChanged" });
    },
    onSuccess: (view) => {
      void bookChangeEffects.readingQueueChanged(queryClient, { change: "statusChanged", view });
      void resetRelationshipReaderViews(queryClient);
      void bookChangeEffects.readerSourcesChanged(queryClient);
    },
  });
}

function applyReadingQueueView(queryClient: QueryClient, view: ReadingQueueView) {
  void bookChangeEffects.readingQueueChanged(queryClient, { change: "queueChanged", view });
}

function readingQueueQueryOptions(params?: ReadingQueueControllerGetQueueParams) {
  return queryOptions({
    queryFn: async ({ signal }): Promise<ReadingQueueView> =>
      ReadingQueueViewSchema.parse(await readingQueueControllerGetQueue(params, { signal })),
    queryKey: readingQueueKeys.queue(params),
  });
}

function refreshQueueAfterUncertainWrite(queryClient: QueryClient, error: Error) {
  const isConflict = isApiErrorStatus(error, HTTP_STATUS.conflict);
  if (!isConflict && classifyMutationError(error).kind === "rejected") return;
  void bookChangeEffects.readingQueueChanged(queryClient, { change: "queueChanged" });
}

function refreshQueueOnConflict(queryClient: QueryClient, error: Error) {
  if (!isApiErrorStatus(error, HTTP_STATUS.conflict)) return;
  void bookChangeEffects.readingQueueChanged(queryClient, { change: "queueChanged" });
}

function reorderQueueView(view: ReadingQueueView, order: string[]): ReadingQueueView {
  const itemById = new Map(view.items.map((item) => [item.book.id, item]));
  const items = order
    .map((bookId) => itemById.get(bookId))
    .filter((item): item is ReadingQueueItemView => item !== undefined)
    .map((item, index) => ({ ...item, position: index + 1 }));

  return { ...view, count: items.length, items };
}
