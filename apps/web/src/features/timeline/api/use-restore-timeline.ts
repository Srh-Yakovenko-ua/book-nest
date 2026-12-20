import { useMutation, useQueryClient } from "@tanstack/react-query";

import { matchesApiRoot } from "@/lib/query-keys";
import { timelinesControllerRestoreTimeline } from "@/shared/api/generated/endpoints/timelines/timelines";

import { invalidateTimelineLineQueries, invalidateTimelineLocations } from "./timeline-keys";

type RestoreTimelineVariables = {
  bookId: string;
  expectedDeletedAt: string;
  timelineId: string;
};

export function useRestoreTimeline() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ expectedDeletedAt, timelineId }: RestoreTimelineVariables) => {
      await timelinesControllerRestoreTimeline(timelineId, { expectedDeletedAt });
    },
    onSuccess: (_data, { bookId }) => {
      void invalidateTimelineLineQueries(queryClient, { bookId });
      void invalidateTimelineLocations(queryClient, { bookId });
      void queryClient.invalidateQueries({ predicate: matchesApiRoot("/api/trash") });
    },
  });
}
