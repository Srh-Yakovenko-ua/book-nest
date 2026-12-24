import type { BulkOwnershipTarget } from "@app/shared";

import { BOOK_BULK_LIMITS } from "@app/shared";

import type { LibraryListParams } from "./library-query";

export type UnsetOwnershipTarget = Exclude<BulkOwnershipTarget, "none">;

type UnsetOwnershipConfig = {
  bulkStatuses: readonly UnsetOwnershipTarget[];
  pageSize: number;
  searchDebounceMs: number;
  selectedMax: number;
};

export const UNSET_OWNERSHIP = {
  bulkStatuses: ["owned", "want_to_buy"],
  pageSize: 24,
  searchDebounceMs: 250,
  selectedMax: BOOK_BULK_LIMITS.bookIdsMax,
} as const satisfies UnsetOwnershipConfig;

export function shownBooksToAdd<Book extends { id: string }>({
  chosen,
  shown,
}: {
  chosen: readonly Book[];
  shown: readonly Book[];
}): { fitting: Book[]; missingCount: number } {
  const chosenIds = new Set(chosen.map(({ id }) => id));
  const missing = shown.filter(({ id }) => !chosenIds.has(id));
  const room = Math.max(0, UNSET_OWNERSHIP.selectedMax - chosen.length);
  return { fitting: missing.slice(0, room), missingCount: missing.length };
}

export function unsetOwnershipParams(search: string): LibraryListParams {
  const query = search.trim();
  return {
    ageCategory: [],
    author: [],
    format: [],
    genre: [],
    language: [],
    owner: ["none"],
    pageSize: UNSET_OWNERSHIP.pageSize,
    publisher: [],
    status: [],
    tag: [],
    ...(query === "" ? {} : { q: query }),
  };
}
