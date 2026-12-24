import type { BookRestoreReceipt } from "@app/shared";

import type { TrashControllerListParams } from "@/shared/api/generated/model";

const TRASH_ROOT = "/api/trash";

export const trashKeys = {
  bookRestorePreview: (receipts: readonly BookRestoreReceipt[]) =>
    [
      TRASH_ROOT,
      "book-restore-preview",
      ...receipts.map(({ bookId, expectedDeletedAt }) => `${bookId}@${expectedDeletedAt}`).sort(),
    ] as const,
  list: (params: TrashControllerListParams) => [TRASH_ROOT, "list", params] as const,
  root: [TRASH_ROOT] as const,
  summary: [TRASH_ROOT, "summary"] as const,
};
