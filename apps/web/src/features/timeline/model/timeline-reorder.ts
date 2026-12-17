import type { TimelineReorderScope } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { TimelineEventsFilterState } from "./timeline-events-query";

import { hasActiveEventFilters } from "./timeline-events-query";

export type TimelineReorderAvailability =
  | { kind: "allowed"; scope: TimelineReorderScope }
  | { kind: "blocked"; reason: "criteria" | "stale" };

const BLOCKED_BY_CRITERIA = { kind: "blocked", reason: "criteria" } as const;

export function timelineReorderAvailability({
  filters,
  isCurrentList,
}: {
  filters: TimelineEventsFilterState;
  isCurrentList: boolean;
}): TimelineReorderAvailability {
  if (!isCurrentList) return { kind: "blocked", reason: "stale" };
  if (hasActiveEventFilters(filters)) return BLOCKED_BY_CRITERIA;

  switch (filters.sort) {
    case "book_order":
      return { kind: "allowed", scope: "book" };
    case "importance":
    case "newest":
    case "oldest":
      return BLOCKED_BY_CRITERIA;
    case "timeline_order":
      return { kind: "allowed", scope: "timeline" };
    default:
      return assertNever(filters.sort);
  }
}
