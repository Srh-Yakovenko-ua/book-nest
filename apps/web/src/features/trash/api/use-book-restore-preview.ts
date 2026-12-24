import type { BookRestoreReceipt, BulkRestorePreview } from "@app/shared";

import { BulkRestorePreviewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { bulkBooksControllerRestorePreview } from "@/shared/api/generated/endpoints/books/books";

import { trashKeys } from "./trash-keys";

export type BookRestorePreviewQuery = ReturnType<typeof useBookRestorePreview>;

export async function fetchBookRestorePreview(
  receipts: readonly BookRestoreReceipt[],
  options?: { signal: AbortSignal },
): Promise<BulkRestorePreview> {
  return BulkRestorePreviewSchema.parse(
    await bulkBooksControllerRestorePreview({ receipts: [...receipts] }, options),
  );
}

export function useBookRestorePreview({
  isPaused = false,
  receipts,
}: {
  isPaused?: boolean;
  receipts: readonly BookRestoreReceipt[];
}) {
  return useQuery({
    enabled: !isPaused && receipts.length > 0,
    gcTime: 0,
    queryFn: ({ signal }) => fetchBookRestorePreview(receipts, { signal }),
    queryKey: trashKeys.bookRestorePreview(receipts),
    refetchOnMount: "always",
    staleTime: 0,
  });
}
