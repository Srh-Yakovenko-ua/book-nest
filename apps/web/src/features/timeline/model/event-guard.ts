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
};

export type TimelineBulkReveal = { kind: "all" } | { kind: "line"; timelineId: string };

export type TimelineGuardScope = {
  bookId: string;
  grants: TimelineRevealGrants;
  reader: TimelineReader;
};

export type TimelineReader = Pick<TimelineReadingPosition, "currentPage" | "state">;

export type TimelineRevealGrants = {
  bulk: Nullable<TimelineBulkReveal>;
  eventIds: ReadonlySet<string>;
};

type EventGuardInput = {
  event: GuardableEvent;
  scope: TimelineGuardScope;
};

export const NO_REVEAL_GRANTS: TimelineRevealGrants = { bulk: null, eventIds: new Set() };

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
  if (scope.grants.eventIds.has(event.id)) return { grant: "event", kind: "revealed" };
  return { kind: "masked", reason };
}

export function isEventShown(input: EventGuardInput): boolean {
  return eventGuardReason(input) === null;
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
