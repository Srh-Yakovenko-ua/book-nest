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

import { classifyMutationError, HTTP_STATUS, isApiErrorStatus } from "@/lib/api-errors";
import { assertCurrentSession, captureSession } from "@/lib/auth-bridge";
import {
  readingQueueControllerAddToQueue,
  readingQueueControllerGetQueue,
  readingQueueControllerRemoveFromQueue,
  readingQueueControllerReorder,
  readingQueueControllerStartReading,
  readingQueueControllerSummary,
} from "@/shared/api/generated/endpoints/reading-queue/reading-queue";

import type { BookChange } from "./book-change-families";

import { queuePositionOf } from "../model/queue-placement";
import { bookChangeEffects } from "./book-change-effects";
import { refuseConflictingWrite } from "./book-write-conflicts";
import { matchesUnfilteredReadingQueueKey, readingQueueKeys } from "./reading-queue-keys";
import { pendingQueueWrites, queueWriteKeys } from "./reading-queue-write-keys";

const QUEUE_ORDER_SCOPE = { id: queueWriteKeys.reorder.join("/") } as const;

type QueueRemoval = {
  removed: ReadingQueueRemovedEntry;
  view: ReadingQueueView;
};

type QueueReorder = {
  arranged: ReadingQueueView | undefined;
  confirmed: ReadingQueueView | undefined;
};

type QueueReturn = {
  position: Nullable<number>;
  view: ReadingQueueView;
};

export function useAddToReadingQueue() {
  const queryClient = useQueryClient();
  const sync = useReadingQueueSync("queueChanged");

  return useMutation({
    mutationFn: async (input: AddToReadingQueueInput) =>
      ReadingQueueViewSchema.parse(await readingQueueControllerAddToQueue(input)),
    mutationKey: queueWriteKeys.all,
    onError: (error) => reconcileFailedQueueWrite(queryClient, { change: "queueChanged", error }),
    onMutate: refuseConflictingWrite,
    onSuccess: (view) => sync(view),
  });
}

export function useReadFreshReadingQueue() {
  const queryClient = useQueryClient();

  return (): Promise<ReadingQueueView> =>
    queryClient.fetchQuery({ ...readingQueueQueryOptions(), staleTime: 0 });
}

export function useReadingQueue(
  params?: ReadingQueueControllerGetQueueParams,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery({
    ...readingQueueQueryOptions(params),
    enabled,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: true,
  });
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
    refetchOnWindowFocus: true,
  });
}

export function useReadingQueueSync(change: BookChange) {
  const queryClient = useQueryClient();

  return (view?: ReadingQueueView) => {
    void bookChangeEffects.readingQueueChanged(queryClient, { change, view });
  };
}

export function useRemoveFromQueue() {
  const queryClient = useQueryClient();
  const sync = useReadingQueueSync("queueChanged");

  return useMutation({
    mutationFn: async (bookId: string): Promise<QueueRemoval> => {
      const { removed, ...view } = ReadingQueueRemovalViewSchema.parse(
        await readingQueueControllerRemoveFromQueue(bookId),
      );
      return { removed, view };
    },
    mutationKey: queueWriteKeys.all,
    onError: (error) => reconcileFailedQueueWrite(queryClient, { change: "queueChanged", error }),
    onMutate: refuseConflictingWrite,
    onSuccess: ({ view }) => sync(view),
  });
}

export function useReorderReadingQueue(params?: ReadingQueueControllerGetQueueParams) {
  const queryClient = useQueryClient();
  const queueKey = readingQueueKeys.queue(params);
  const sync = useReadingQueueSync("queueReordered");

  return useMutation<ReadingQueueView, Error, string[], QueueReorder>({
    mutationFn: async (order) =>
      ReadingQueueViewSchema.parse(await readingQueueControllerReorder({ order })),
    mutationKey: queueWriteKeys.reorder,
    onError: (_error, _order, reorder) => {
      const queue = queryClient.getQueryState<ReadingQueueView>(queueKey);
      const isOnlyWrite = pendingQueueWrites(queryClient).length === 1;
      const isUntouched = queue?.data === reorder?.arranged && queue?.isInvalidated === false;
      if (isOnlyWrite && isUntouched && reorder?.confirmed !== undefined) {
        queryClient.setQueryData<ReadingQueueView>(queueKey, reorder.confirmed);
      }
      void bookChangeEffects.readingQueueChanged(queryClient, { change: "queueReordered" });
    },
    onMutate: async (order, context) => {
      refuseConflictingWrite(order, context);
      const scope = captureSession();
      await queryClient.cancelQueries({ queryKey: queueKey });
      assertCurrentSession(scope);
      return arrangeQueue(queryClient, { order, queueKey });
    },
    onSuccess: (view) => sync(view),
    scope: QUEUE_ORDER_SCOPE,
  });
}

export function useReturnToReadingQueue() {
  const queryClient = useQueryClient();
  const sync = useReadingQueueSync("queueChanged");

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
    mutationKey: queueWriteKeys.all,
    onError: (error) => reconcileFailedQueueWrite(queryClient, { change: "queueChanged", error }),
    onMutate: refuseConflictingWrite,
    onSuccess: ({ view }) => sync(view),
  });
}

export function useStartReadingFromQueue() {
  const queryClient = useQueryClient();
  const sync = useReadingQueueSync("readingChanged");

  return useMutation({
    mutationFn: async ({ bookId, removeFromQueue }: { bookId: string; removeFromQueue: boolean }) =>
      ReadingQueueViewSchema.parse(
        await readingQueueControllerStartReading(bookId, { removeFromQueue }),
      ),
    mutationKey: queueWriteKeys.all,
    onError: (error) => reconcileFailedQueueWrite(queryClient, { change: "readingChanged", error }),
    onMutate: refuseConflictingWrite,
    onSuccess: (view) => sync(view),
  });
}

function arrangeQueue(
  queryClient: QueryClient,
  { order, queueKey }: { order: string[]; queueKey: ReturnType<typeof readingQueueKeys.queue> },
): QueueReorder {
  const queue = queryClient.getQueryState<ReadingQueueView>(queueKey);
  if (queue?.data === undefined || !matchesUnfilteredReadingQueueKey({ queryKey: queueKey })) {
    return { arranged: undefined, confirmed: undefined };
  }
  const isOnlyWrite = pendingQueueWrites(queryClient).length === 1;
  const arranged = queryClient.setQueryData<ReadingQueueView>(
    queueKey,
    reorderQueueView(queue.data, order),
    { updatedAt: queue.dataUpdatedAt },
  );

  return { arranged, confirmed: isOnlyWrite ? queue.data : undefined };
}

function readingQueueQueryOptions(params?: ReadingQueueControllerGetQueueParams) {
  return queryOptions({
    queryFn: async ({ signal }): Promise<ReadingQueueView> =>
      ReadingQueueViewSchema.parse(await readingQueueControllerGetQueue(params, { signal })),
    queryKey: readingQueueKeys.queue(params),
  });
}

function reconcileFailedQueueWrite(
  queryClient: QueryClient,
  { change, error }: { change: BookChange; error: Error },
): void {
  const isConflict = isApiErrorStatus(error, HTTP_STATUS.conflict);
  if (isConflict || classifyMutationError(error).kind === "unknown") {
    void bookChangeEffects.readingQueueChanged(queryClient, { change });
    return;
  }
  void bookChangeEffects.queueWriteFailed(queryClient);
}

function reorderQueueView(view: ReadingQueueView, order: string[]): ReadingQueueView {
  const itemById = new Map(view.items.map((item) => [item.book.id, item]));
  const items = order
    .map((bookId) => itemById.get(bookId))
    .filter((item): item is ReadingQueueItemView => item !== undefined)
    .map((item, index) => ({ ...item, position: index + 1 }));

  return { ...view, count: items.length, items };
}
