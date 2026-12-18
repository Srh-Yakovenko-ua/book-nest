import type { TimelineEventView, TimelineView } from "@app/shared";

export function eventMoveTargets({
  event,
  timelines,
}: {
  event: Pick<TimelineEventView, "timelineId">;
  timelines: readonly TimelineView[];
}): TimelineView[] {
  return timelines.filter((timeline) => timeline.id !== event.timelineId);
}
