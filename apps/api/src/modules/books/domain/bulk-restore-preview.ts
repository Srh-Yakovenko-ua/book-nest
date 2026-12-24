import type { BookRestoreReceipt, BulkRestorePreviewItem, Nullable } from "@app/shared";

import { isEqual, parseISO } from "date-fns";

export type BookRestoreSnapshot = {
  deletedAt: Nullable<Date>;
  id: string;
  partNumber: Nullable<number>;
  seriesId: Nullable<string>;
  title: string;
};

export type SeriesSlot = { partNumber: number; seriesId: string };

export function listRequestedSlots({
  receipts,
  snapshotById,
}: {
  receipts: BookRestoreReceipt[];
  snapshotById: ReadonlyMap<string, BookRestoreSnapshot>;
}): SeriesSlot[] {
  return receipts.flatMap((receipt) => {
    const snapshot = snapshotById.get(receipt.bookId);
    if (snapshot === undefined || !isReceiptCurrent({ receipt, snapshot })) {
      return [];
    }
    const slot = toSeriesSlot(snapshot);
    return slot === null ? [] : [slot];
  });
}

export function previewBookRestore({
  occupiedSlots,
  receipt,
  snapshot,
}: {
  occupiedSlots: readonly SeriesSlot[];
  receipt: BookRestoreReceipt;
  snapshot: BookRestoreSnapshot | undefined;
}): BulkRestorePreviewItem {
  const { bookId } = receipt;
  if (snapshot === undefined) {
    return { bookId, status: "unavailable" };
  }
  const { title } = snapshot;
  if (snapshot.deletedAt === null) {
    return { bookId, status: "already_active", title };
  }
  if (!isReceiptCurrent({ receipt, snapshot })) {
    return { bookId, status: "stale_version", title };
  }
  const isSlotTaken = occupiedSlots.some(
    ({ partNumber, seriesId }) =>
      partNumber === snapshot.partNumber && seriesId === snapshot.seriesId,
  );
  return isSlotTaken
    ? { bookId, reason: "part_number_taken", status: "blocked", title }
    : { bookId, status: "ready", title };
}

function isReceiptCurrent({
  receipt,
  snapshot,
}: {
  receipt: BookRestoreReceipt;
  snapshot: BookRestoreSnapshot;
}): boolean {
  return (
    snapshot.deletedAt !== null && isEqual(snapshot.deletedAt, parseISO(receipt.expectedDeletedAt))
  );
}

function toSeriesSlot({ partNumber, seriesId }: BookRestoreSnapshot): Nullable<SeriesSlot> {
  return partNumber === null || seriesId === null ? null : { partNumber, seriesId };
}
