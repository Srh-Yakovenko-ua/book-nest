import type {
  Nullable,
  TimelineEventPositionStatus,
  TimelineOverviewView,
  TimelineReadingPosition,
} from "@app/shared";

import {
  TimelineColorKeySchema,
  timelineEventPositionStatus,
  TimelineEventTypeSchema,
  TimelineImportanceSchema,
} from "@app/shared";

import type { TimelineLineProjection } from "./timeline-line-projection.js";

export type OverviewAggregateInput = {
  byImportance: { count: number; importance: string }[];
  byType: { count: number; eventType: string }[];
  chapterDensity: { chapter: Nullable<string>; count: number }[];
  resolvedCount: number;
  totalEvents: number;
  unmarkedPageCounts: { count: number; pageNumber: Nullable<number> }[];
  unresolvedCount: number;
};

export type OverviewTimelineInput = {
  colorKey: string;
  eventsCount: number;
  id: string;
  name: string;
};

type PositionSplit = Record<TimelineEventPositionStatus, number>;

export function buildTimelineOverview({
  aggregate,
  projection,
  readingPosition,
  timelines,
}: {
  aggregate: OverviewAggregateInput;
  projection: TimelineLineProjection;
  readingPosition: TimelineReadingPosition;
  timelines: OverviewTimelineInput[];
}): TimelineOverviewView {
  const split = splitByReadingPosition({
    pageCounts: aggregate.unmarkedPageCounts,
    readingPosition,
  });

  return {
    byImportance: aggregate.byImportance.map((row) => ({
      count: row.count,
      importance: TimelineImportanceSchema.parse(row.importance),
    })),
    byTimeline: toLineDistribution({ projection, timelines }),
    byType: aggregate.byType.map((row) => ({
      count: row.count,
      eventType: TimelineEventTypeSchema.parse(row.eventType),
    })),
    chapterDensity: aggregate.chapterDensity,
    eventsAfterPosition: split.future,
    eventsBeforePosition: split.reached,
    eventsUnknownPosition: split.unknown,
    readingPosition,
    resolvedCount: aggregate.resolvedCount,
    totalEvents: aggregate.totalEvents,
    unresolvedCount: aggregate.unresolvedCount,
  };
}

function splitByReadingPosition({
  pageCounts,
  readingPosition,
}: {
  pageCounts: OverviewAggregateInput["unmarkedPageCounts"];
  readingPosition: TimelineReadingPosition;
}): PositionSplit {
  return pageCounts.reduce<PositionSplit>(
    (split, row) => {
      const status = timelineEventPositionStatus({
        pageNumber: row.pageNumber,
        reader: readingPosition,
      });
      return { ...split, [status]: split[status] + row.count };
    },
    { future: 0, reached: 0, unknown: 0 },
  );
}

function toLineDistribution({
  projection,
  timelines,
}: {
  projection: TimelineLineProjection;
  timelines: OverviewTimelineInput[];
}): TimelineOverviewView["byTimeline"] {
  return timelines.flatMap((timeline) => {
    const line = projection.get(timeline.id);
    if (line === undefined) {
      return [];
    }
    return [
      {
        colorKey: line.exposed ? TimelineColorKeySchema.parse(timeline.colorKey) : null,
        count: timeline.eventsCount,
        slot: line.slot,
        timelineId: timeline.id,
        timelineName: line.exposed ? timeline.name : null,
      },
    ];
  });
}
