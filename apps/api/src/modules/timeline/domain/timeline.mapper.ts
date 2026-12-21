import type {
  CreatedEventRelationView,
  Nullable,
  TimelineEventDetailView,
  TimelineEventGuard,
  TimelineEventPreview,
  TimelineEventRelationEntry,
  TimelineEventView,
  TimelineView,
} from "@app/shared";

import {
  TimelineColorKeySchema,
  TimelineEventTypeSchema,
  TimelineImportanceSchema,
  TimelineRelationTypeSchema,
  TimelineThreadStatusSchema,
} from "@app/shared";

import type { TimelineLineProjection } from "./timeline-line-projection.js";

type CreatedRelationRow = {
  createdAt: Date;
  id: string;
  relationType: string;
  sourceEventId: string;
  targetEvent: EventPreviewRow;
  targetEventId: string;
};

type EventDetailRow = EventRow & {
  incomingRelations: (RelationRow & { sourceEvent: EventPreviewRow })[];
  outgoingRelations: (RelationRow & { targetEvent: EventPreviewRow })[];
  resolvedBy: Nullable<EventPreviewRow>;
  resolves: EventPreviewRow[];
};

type EventGuardRow = {
  bookId: string;
  isSpoiler: boolean;
  pageNumber: Nullable<number>;
  timelineId: string;
  updatedAt: Date;
};

type EventPreviewRow = EventGuardRow & {
  bookOrder: number;
  chapter: Nullable<string>;
  id: string;
  timeline: { name: string };
  title: string;
};

type EventRow = {
  bookId: string;
  bookOrder: number;
  chapter: Nullable<string>;
  createdAt: Date;
  description: Nullable<string>;
  eventType: string;
  id: string;
  importance: string;
  isSpoiler: boolean;
  location: Nullable<string>;
  pageNumber: Nullable<number>;
  personalNote: Nullable<string>;
  resolvedBy: Nullable<EventGuardRow>;
  resolvedByEventId: Nullable<string>;
  storyTime: Nullable<string>;
  summary: Nullable<string>;
  threadStatus: Nullable<string>;
  timeline: { colorKey: string; name: string };
  timelineId: string;
  timelineOrder: number;
  title: string;
  updatedAt: Date;
};

type RelationRow = {
  id: string;
  relationType: string;
};

type TimelineRow = {
  colorKey: string;
  createdAt: Date;
  description: Nullable<string>;
  id: string;
  isDefault: boolean;
  name: string;
  position: number;
  updatedAt: Date;
};

export function toCreatedRelationView({
  projection,
  row,
}: {
  projection: TimelineLineProjection;
  row: CreatedRelationRow;
}): Nullable<CreatedEventRelationView> {
  const target = toEventPreview({ projection, row: row.targetEvent });
  if (target === null) {
    return null;
  }
  return {
    createdAt: row.createdAt.toISOString(),
    id: row.id,
    relationType: TimelineRelationTypeSchema.parse(row.relationType),
    sourceEventId: row.sourceEventId,
    target,
    targetEventId: row.targetEventId,
  };
}

export function toEventDetailView({
  projection,
  row,
}: {
  projection: TimelineLineProjection;
  row: EventDetailRow;
}): Nullable<TimelineEventDetailView> {
  const event = toEventView({ projection, row });
  if (event === null) {
    return null;
  }
  return {
    ...event,
    relations: {
      incoming: row.incomingRelations.flatMap((relation) =>
        toRelationEntries({
          direction: "incoming",
          event: relation.sourceEvent,
          projection,
          relation,
        }),
      ),
      outgoing: row.outgoingRelations.flatMap((relation) =>
        toRelationEntries({
          direction: "outgoing",
          event: relation.targetEvent,
          projection,
          relation,
        }),
      ),
    },
    resolvedBy:
      row.resolvedBy === null ? null : toEventPreview({ projection, row: row.resolvedBy }),
    resolves: row.resolves.flatMap((resolved) => {
      const preview = toEventPreview({ projection, row: resolved });
      return preview === null ? [] : [preview];
    }),
  };
}

export function toEventView({
  projection,
  row,
}: {
  projection: TimelineLineProjection;
  row: EventRow;
}): Nullable<TimelineEventView> {
  const line = projection.get(row.timelineId);
  if (line === undefined) {
    return null;
  }
  return {
    bookId: row.bookId,
    bookOrder: row.bookOrder,
    chapter: row.chapter,
    createdAt: row.createdAt.toISOString(),
    description: row.description,
    eventType: TimelineEventTypeSchema.parse(row.eventType),
    id: row.id,
    importance: TimelineImportanceSchema.parse(row.importance),
    isSpoiler: row.isSpoiler,
    location: row.location,
    pageNumber: row.pageNumber,
    personalNote: row.personalNote,
    resolvedByEventId: row.resolvedByEventId,
    resolvedByGuard: row.resolvedBy === null ? null : toEventGuard(row.resolvedBy),
    storyTime: row.storyTime,
    summary: row.summary,
    threadStatus:
      row.threadStatus === null ? null : TimelineThreadStatusSchema.parse(row.threadStatus),
    timelineColorKey: line.exposed ? TimelineColorKeySchema.parse(row.timeline.colorKey) : null,
    timelineId: row.timelineId,
    timelineName: line.exposed ? row.timeline.name : null,
    timelineOrder: row.timelineOrder,
    timelineSlot: line.slot,
    title: row.title,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTimelineView({
  eventsCount,
  projection,
  timeline,
}: {
  eventsCount: number;
  projection: TimelineLineProjection;
  timeline: TimelineRow;
}): Nullable<TimelineView> {
  const line = projection.get(timeline.id);
  if (line === undefined) {
    return null;
  }
  return {
    colorKey: line.exposed ? TimelineColorKeySchema.parse(timeline.colorKey) : null,
    createdAt: timeline.createdAt.toISOString(),
    description: line.exposed ? timeline.description : null,
    eventsCount,
    id: timeline.id,
    isDefault: timeline.isDefault,
    name: line.exposed ? timeline.name : null,
    position: timeline.position,
    slot: line.slot,
    updatedAt: timeline.updatedAt.toISOString(),
  };
}

function toEventGuard(row: EventGuardRow): TimelineEventGuard {
  return {
    bookId: row.bookId,
    isSpoiler: row.isSpoiler,
    pageNumber: row.pageNumber,
    timelineId: row.timelineId,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toEventPreview({
  projection,
  row,
}: {
  projection: TimelineLineProjection;
  row: EventPreviewRow;
}): Nullable<TimelineEventPreview> {
  const line = projection.get(row.timelineId);
  if (line === undefined) {
    return null;
  }
  return {
    bookId: row.bookId,
    bookOrder: row.bookOrder,
    chapter: row.chapter,
    id: row.id,
    isSpoiler: row.isSpoiler,
    pageNumber: row.pageNumber,
    timelineId: row.timelineId,
    timelineName: line.exposed ? row.timeline.name : null,
    timelineSlot: line.slot,
    title: row.title,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toRelationEntries({
  direction,
  event,
  projection,
  relation,
}: {
  direction: TimelineEventRelationEntry["direction"];
  event: EventPreviewRow;
  projection: TimelineLineProjection;
  relation: RelationRow;
}): TimelineEventRelationEntry[] {
  const preview = toEventPreview({ projection, row: event });
  if (preview === null) {
    return [];
  }
  return [
    {
      direction,
      event: preview,
      id: relation.id,
      relationType: TimelineRelationTypeSchema.parse(relation.relationType),
    },
  ];
}
