import type {
  Nullable,
  TimelineEventView,
  TimelineReadingPosition,
  TimelineThreadStatus,
} from "@app/shared";

import { timelineEventPositionStatus } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

export type EventGuardReason = "future" | "manual" | "unknown";

export type EventVisibility =
  | { grant: "bulk" | "event"; kind: "revealed" }
  | { kind: "masked"; reason: EventGuardReason }
  | { kind: "visible" };

export type GuardableEvent = {
  bookId: Nullable<string>;
  id: string;
  isSpoiler: boolean;
  pageNumber: Nullable<number>;
  timelineId: string;
  updatedAt: string;
};

export type TimelineBulkReveal = { kind: "all" } | { kind: "line"; timelineId: string };

export type TimelineEventGrant = Pick<
  GuardableEvent,
  "isSpoiler" | "pageNumber" | "timelineId" | "updatedAt"
>;

export type TimelineEventGrants = ReadonlyMap<string, TimelineEventGrant>;

export type TimelineGuardScope = {
  bookId: string;
  grants: TimelineRevealGrants;
  reader: TimelineReader;
};

export type TimelineReader = Pick<TimelineReadingPosition, "currentPage" | "state">;

export type TimelineRevealGrants = {
  bulk: Nullable<TimelineBulkReveal>;
  events: TimelineEventGrants;
};

type EventGuardInput = {
  event: GuardableEvent;
  scope: TimelineGuardScope;
};

export const NO_REVEAL_GRANTS: TimelineRevealGrants = { bulk: null, events: new Map() };

export const GUARD_REASON_LABEL_KEYS = {
  future: "timeline.guarded.future",
  manual: "common.spoiler.hidden",
  unknown: "timeline.guarded.unknown",
} as const satisfies Record<EventGuardReason, string>;

export function eventGuardReason(input: EventGuardInput): Nullable<EventGuardReason> {
  const visibility = eventVisibility(input);
  return visibility.kind === "masked" ? visibility.reason : null;
}

export function eventVisibility({ event, scope }: EventGuardInput): EventVisibility {
  if (event.bookId !== scope.bookId) return { kind: "masked", reason: "unknown" };

  const reason = protectionReason({ event, reader: scope.reader });
  if (reason === null) return { kind: "visible" };
  if (isCoveredByBulk({ bulk: scope.grants.bulk, event }))
    return { grant: "bulk", kind: "revealed" };
  if (isEventGrantCurrent({ event, grant: scope.grants.events.get(event.id) }))
    return { grant: "event", kind: "revealed" };
  return { kind: "masked", reason };
}

export function grantEventReveal({
  event,
  grants,
}: {
  event: GuardableEvent;
  grants: TimelineEventGrants;
}): TimelineEventGrants {
  const { isSpoiler, pageNumber, timelineId, updatedAt } = event;
  return new Map(grants).set(event.id, { isSpoiler, pageNumber, timelineId, updatedAt });
}

export function isEventShown(input: EventGuardInput): boolean {
  return eventGuardReason(input) === null;
}

export function revokeEventReveals({
  eventIds,
  grants,
}: {
  eventIds: ReadonlySet<string>;
  grants: TimelineEventGrants;
}): TimelineEventGrants {
  return new Map([...grants].filter(([eventId]) => !eventIds.has(eventId)));
}

export function visibleThreadStatus({
  event,
  scope,
}: {
  event: Pick<TimelineEventView, "resolvedByEventId" | "resolvedByGuard" | "threadStatus">;
  scope: TimelineGuardScope;
}): Nullable<TimelineThreadStatus> {
  const { resolvedByEventId, resolvedByGuard, threadStatus } = event;
  if (threadStatus !== "resolved" || resolvedByEventId === null) return threadStatus;
  if (resolvedByGuard === null) return null;

  const resolver = { ...resolvedByGuard, id: resolvedByEventId };
  return isEventShown({ event: resolver, scope }) ? "resolved" : null;
}

function isCoveredByBulk({
  bulk,
  event,
}: {
  bulk: Nullable<TimelineBulkReveal>;
  event: GuardableEvent;
}): boolean {
  if (bulk === null) return false;
  if (bulk.kind === "all") return true;
  return bulk.timelineId === event.timelineId;
}

function isEventGrantCurrent({
  event,
  grant,
}: {
  event: GuardableEvent;
  grant: TimelineEventGrant | undefined;
}): boolean {
  if (grant === undefined) return false;
  const protectionMatches =
    grant.isSpoiler === event.isSpoiler &&
    grant.pageNumber === event.pageNumber &&
    grant.timelineId === event.timelineId;
  return protectionMatches && event.updatedAt === grant.updatedAt;
}

function protectionReason({
  event,
  reader,
}: {
  event: GuardableEvent;
  reader: TimelineReader;
}): Nullable<EventGuardReason> {
  if (event.isSpoiler) return "manual";

  const status = timelineEventPositionStatus({ pageNumber: event.pageNumber, reader });
  switch (status) {
    case "future":
      return "future";
    case "reached":
      return null;
    case "unknown":
      return "unknown";
    default:
      return assertNever(status);
  }
}
