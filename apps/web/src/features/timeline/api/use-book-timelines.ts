import type { Nullable, TimelineListView } from "@app/shared";

import { TimelineListViewSchema } from "@app/shared";
import { hashKey, useQuery } from "@tanstack/react-query";

import { timelinesControllerListTimelines } from "@/shared/api/generated/endpoints/timelines/timelines";

import type { TimelineBulkReveal } from "../model/event-guard";
import type { TimelineProjection } from "../model/timeline-projection";

import { toRevealParams } from "../model/timeline-projection";
import { timelineKeys } from "./timeline-keys";

export async function readBookTimelines({
  bookId,
  bulk,
  signal,
}: {
  bookId: string;
  bulk: Nullable<TimelineBulkReveal>;
  signal?: AbortSignal;
}): Promise<TimelineListView> {
  const response = await timelinesControllerListTimelines(bookId, toRevealParams(bulk), {
    signal,
  });
  return TimelineListViewSchema.parse(response);
}

export function useBookTimelines(bookId: string, projection: TimelineProjection) {
  return useQuery({
    placeholderData: (previousData, previousQuery) => {
      if (previousData === undefined || previousQuery === undefined) return undefined;
      const [, , previousBookId, previousProjection] = previousQuery.queryKey;
      if (previousBookId !== bookId) return undefined;
      return revealsNoMoreThan({ next: projection, previous: previousProjection })
        ? previousData
        : withoutLineMetadata(previousData);
    },
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      readBookTimelines({ bookId, bulk: projection.bulk, signal }),
    queryKey: timelineKeys.timelinesView(bookId, projection),
  });
}

function revealsNoMoreThan({
  next,
  previous,
}: {
  next: TimelineProjection;
  previous: TimelineProjection;
}): boolean {
  return previous.bulk === null && hashKey([previous.reader]) === hashKey([next.reader]);
}

function withoutLineMetadata(list: TimelineListView): TimelineListView {
  return {
    timelines: list.timelines.map((line) => ({
      ...line,
      colorKey: null,
      description: null,
      name: null,
    })),
  };
}
