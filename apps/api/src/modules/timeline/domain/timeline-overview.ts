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
  readingPosition,
  timelines,
}: {
  aggregate: OverviewAggregateInput;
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
    byTimeline: timelines.map((timeline) => ({
      colorKey: TimelineColorKeySchema.parse(timeline.colorKey),
      count: timeline.eventsCount,
      timelineId: timeline.id,
      timelineName: timeline.name,
    })),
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
