import type { TimelineReadingPosition } from "@app/shared";

export type EventVisibility = {
  reader: TimelineReadingPosition;
  reveal: TimelineRevealScope;
};

export type TimelineRevealScope =
  { kind: "all" } | { kind: "line"; timelineId: string } | { kind: "none" };

export const NO_REVEAL: TimelineRevealScope = { kind: "none" };

export function toTimelineRevealScope({
  revealAll,
  revealTimelineId,
}: {
  revealAll: boolean | undefined;
  revealTimelineId: string | undefined;
}): TimelineRevealScope {
  if (revealAll === true) {
    return { kind: "all" };
  }
  if (revealTimelineId !== undefined) {
    return { kind: "line", timelineId: revealTimelineId };
  }
  return NO_REVEAL;
}
