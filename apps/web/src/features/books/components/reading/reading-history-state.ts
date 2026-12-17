import type { ReadingHistoryView } from "@app/shared";

import type { ContentQuerySource, ResolvedContentState } from "@/lib/content-state";

import { resolveContentState, toContentRequest } from "@/lib/content-state";

import { hasReadingProgress } from "./reading-progress-guard";

type ReadingHistoryQuerySource = ContentQuerySource & {
  data: ReadingHistoryView | undefined;
};

export function resolveReadingHistoryState(query: ReadingHistoryQuerySource): ResolvedContentState {
  return resolveContentState({
    base: "unknown",
    criteria: { hasFilters: false, hasSearch: false },
    loadedCount: query.data === undefined ? undefined : progressRecordCount(query.data),
    prerequisite: "pending",
    request: toContentRequest(query),
  });
}

function progressRecordCount({ summary }: ReadingHistoryView): number {
  return hasReadingProgress(summary) ? 1 : 0;
}
