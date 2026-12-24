import type { BookRestoreReceipt, BulkRestorePreviewItem } from "@app/shared";

import type { BulkItemResult } from "@/components/bulk-selection/operation-model";

import { unknownResult } from "@/components/bulk-selection/operation-model";
import { assertNever } from "@/lib/assert-never";

export type DeletedVersions = ReadonlyMap<string, string | undefined>;

export const RESTORE_SKIP_REASON = {
  changedRecord: "stale_version",
  seriesSlot: "part_number_taken",
} as const;

export function restorePreviewExclusions({
  bookIds,
  items,
}: {
  bookIds: readonly string[];
  items: readonly BulkRestorePreviewItem[];
}): BulkItemResult[] {
  const itemById = new Map(items.map((item) => [item.bookId, item]));
  return bookIds.flatMap((bookId) => {
    const item = itemById.get(bookId);
    if (item === undefined) return [unknownResult(bookId)];
    if (item.status === "ready") return [];
    return [notReadyResult(item)];
  });
}

export function restoreReadBack(items: readonly BulkRestorePreviewItem[]): BulkItemResult[] {
  return items.map((item): BulkItemResult => {
    if (item.status === "ready" || item.status === "blocked") return unknownResult(item.bookId);
    return { ...notReadyResult(item), proof: "readback" };
  });
}

export function restoreReceipts({
  bookIds,
  versions,
}: {
  bookIds: readonly string[];
  versions: DeletedVersions;
}): BookRestoreReceipt[] {
  return bookIds.flatMap((bookId) => {
    const expectedDeletedAt = versions.get(bookId);
    return expectedDeletedAt === undefined ? [] : [{ bookId, expectedDeletedAt }];
  });
}

export function restoreTitles(items: readonly BulkRestorePreviewItem[]): Map<string, string> {
  return new Map(
    items.flatMap((item) =>
      item.status === "unavailable" ? [] : [[item.bookId, item.title] as const],
    ),
  );
}

function notReadyResult(
  item: Exclude<BulkRestorePreviewItem, { status: "ready" }>,
): BulkItemResult {
  const id = item.bookId;
  switch (item.status) {
    case "already_active":
      return { id, outcome: "already", proof: "response" };
    case "blocked":
      return { id, outcome: "skipped", proof: "response", reason: RESTORE_SKIP_REASON.seriesSlot };
    case "stale_version":
      return {
        id,
        outcome: "skipped",
        proof: "response",
        reason: RESTORE_SKIP_REASON.changedRecord,
      };
    case "unavailable":
      return { id, outcome: "unavailable", proof: "response" };
    default:
      return assertNever(item);
  }
}
