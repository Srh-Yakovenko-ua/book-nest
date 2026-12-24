import type { ReactNode } from "react";

import { BOOK_BULK_LIMITS, LIST_INPUT_LIMITS } from "@app/shared";

import { SelectionProvider } from "@/components/bulk-selection/selection-context";

const SELECTION_MAX = Math.min(BOOK_BULK_LIMITS.bookIdsMax, LIST_INPUT_LIMITS.bulkBookIdsMax);

export function ListSelectionProvider({
  children,
  listId,
}: {
  children: ReactNode;
  listId: string;
}) {
  return (
    <SelectionProvider cap={SELECTION_MAX} key={listId} unit="books">
      {children}
    </SelectionProvider>
  );
}
