import type { Nullable, TimelineReorderScope } from "@app/shared";

import { assertNever } from "@/lib/assert-never";

import type { TimelineEventsFilterState } from "./timeline-events-query";

import { hasActiveEventFilters } from "./timeline-events-query";

export type TimelineReorderAvailability =
  | { kind: "allowed"; scope: TimelineReorderScope }
  | { kind: "blocked"; reason: "filters" | "sort" | "stale" };

const BLOCKED_BY_SORT = { kind: "blocked", reason: "sort" } as const;

export function timelineReorderAvailability({
  filters,
  isCurrentList,
}: {
  filters: TimelineEventsFilterState;
  isCurrentList: boolean;
}): TimelineReorderAvailability {
  if (!isCurrentList) return { kind: "blocked", reason: "stale" };

  const scope = manualOrderScope(filters.sort);
  if (scope === null) return BLOCKED_BY_SORT;
  if (hasActiveEventFilters(filters)) return { kind: "blocked", reason: "filters" };

  return { kind: "allowed", scope };
}

function manualOrderScope(sort: TimelineEventsFilterState["sort"]): Nullable<TimelineReorderScope> {
  switch (sort) {
    case "book_order":
      return "book";
    case "importance":
    case "newest":
    case "oldest":
      return null;
    case "timeline_order":
      return "timeline";
    default:
      return assertNever(sort);
  }
}
