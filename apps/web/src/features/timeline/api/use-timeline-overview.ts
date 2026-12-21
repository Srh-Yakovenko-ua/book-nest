import type { TimelineOverviewView } from "@app/shared";

import { TimelineOverviewViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { timelineEventsControllerOverview } from "@/shared/api/generated/endpoints/timeline-events/timeline-events";

import type { TimelineProjection } from "../model/timeline-projection";

import { toRevealParams } from "../model/timeline-projection";
import { timelineKeys } from "./timeline-keys";

export function useTimelineOverview(bookId: string, projection: TimelineProjection) {
  return useQuery({
    queryFn: async ({ signal }): Promise<TimelineOverviewView> => {
      const response = await timelineEventsControllerOverview(
        bookId,
        toRevealParams(projection.bulk),
        { signal },
      );
      return TimelineOverviewViewSchema.parse(response);
    },
    queryKey: timelineKeys.overviewView(bookId, projection),
  });
}
