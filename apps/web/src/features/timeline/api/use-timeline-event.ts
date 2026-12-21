import type { Nullable, TimelineEventDetailView } from "@app/shared";

import { TimelineEventDetailViewSchema } from "@app/shared";
import { useQuery } from "@tanstack/react-query";

import { timelineEventsControllerGetEvent } from "@/shared/api/generated/endpoints/timeline-events/timeline-events";

import type { TimelineProjection } from "../model/timeline-projection";

import { toRevealParams } from "../model/timeline-projection";
import { timelineKeys } from "./timeline-keys";

export function useTimelineEvent(
  eventId: Nullable<string>,
  projection: Nullable<TimelineProjection>,
) {
  return useQuery({
    enabled: eventId !== null,
    queryFn: async ({ signal }): Promise<TimelineEventDetailView> => {
      const response = await timelineEventsControllerGetEvent(
        eventId ?? "",
        projection === null ? {} : toRevealParams(projection.bulk),
        { signal },
      );
      return TimelineEventDetailViewSchema.parse(response);
    },
    queryKey: timelineKeys.eventView(eventId ?? "", projection),
  });
}
