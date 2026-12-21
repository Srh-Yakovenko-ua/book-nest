import type { Paginator, TimelineEventView } from "@app/shared";

import { PaginatedTimelineEventsSchema } from "@app/shared";
import { hashKey, useInfiniteQuery } from "@tanstack/react-query";

import { timelineEventsControllerListEvents } from "@/shared/api/generated/endpoints/timeline-events/timeline-events";

import type { TimelineEventsFilterState } from "../model/timeline-events-query";
import type { TimelineProjection } from "../model/timeline-projection";

import { toApiParams } from "../model/timeline-events-query";
import { toRevealParams } from "../model/timeline-projection";
import { timelineKeys } from "./timeline-keys";

type TimelineEventsPage = Paginator<TimelineEventView>;

type UseTimelineEventsOptions = {
  enabled?: boolean;
  projection: TimelineProjection;
};

export function useTimelineEvents(
  bookId: string,
  filters: TimelineEventsFilterState,
  { enabled = true, projection }: UseTimelineEventsOptions,
) {
  const projectionScopeHash = hashKey([bookId, projection]);

  return useInfiniteQuery({
    enabled,
    getNextPageParam: (lastPage: TimelineEventsPage) =>
      lastPage.page < lastPage.pagesCount ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: (previousData, previousQuery) => {
      const previousKey = previousQuery?.queryKey;
      if (previousKey === undefined) return undefined;
      return hashKey([previousKey[2], previousKey[4]]) === projectionScopeHash
        ? previousData
        : undefined;
    },
    queryFn: async ({ pageParam, signal }): Promise<TimelineEventsPage> => {
      const response = await timelineEventsControllerListEvents(
        bookId,
        {
          ...toApiParams(filters, pageParam),
          ...toRevealParams(projection.bulk),
        },
        { signal },
      );
      return PaginatedTimelineEventsSchema.parse(response);
    },
    queryKey: timelineKeys.eventsList(bookId, filters, projection),
  });
}
