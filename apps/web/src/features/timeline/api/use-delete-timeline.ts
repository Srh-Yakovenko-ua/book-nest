import type { DeleteTimelineQuery, TimelineDeletionResult } from "@app/shared";

import { TimelineDeletionResultSchema } from "@app/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { matchesApiRoot } from "@/lib/query-keys";
import { timelinesControllerDeleteTimeline } from "@/shared/api/generated/endpoints/timelines/timelines";

import { invalidateTimelineLineQueries, invalidateTimelineLocations } from "./timeline-keys";

type DeleteTimelineVariables = {
  bookId: string;
  query: DeleteTimelineQuery;
  timelineId: string;
};

export function useDeleteTimeline() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      query,
      timelineId,
    }: DeleteTimelineVariables): Promise<TimelineDeletionResult> =>
      TimelineDeletionResultSchema.parse(
        await timelinesControllerDeleteTimeline(timelineId, query),
      ),
    onError: (_error, { bookId }) => {
      void invalidateTimelineLineQueries(queryClient, { bookId });
    },
    onSuccess: (_data, { bookId, query }) => {
      void invalidateTimelineLineQueries(queryClient, { bookId });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
      if (query.strategy === "delete") void invalidateTimelineLocations(queryClient, { bookId });
    },
  });
}
