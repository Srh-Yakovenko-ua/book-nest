import type { EmptyReason } from "@/lib/content-state";

import type { TimelineEventsFilterState } from "./timeline-events-query";

import { eventCriteriaOf, hasEventFacets } from "./timeline-events-query";

export type TimelineEmptyStateKind =
  "book" | "filters" | "line" | "recap" | "search" | "withoutChapter";

export type TimelineFilteredEmptyKind = Exclude<TimelineEmptyStateKind, "book" | "line">;

type TimelineEmptyStateInput = {
  filters: TimelineEventsFilterState;
  reason: EmptyReason;
};

export function resolveTimelineEmptyState({
  filters,
  reason,
}: TimelineEmptyStateInput): TimelineEmptyStateKind {
  if (reason === "initial") return "book";

  const { hasFilters, hasSearch } = eventCriteriaOf(filters);
  if (!hasFilters && !hasSearch) return filters.timelineId === null ? "book" : "line";
  if (hasSearch) return hasFilters ? "filters" : "search";
  if (hasEventFacets(filters)) return "filters";
  if (filters.withoutChapter && !filters.recap) return "withoutChapter";
  if (filters.recap && !filters.withoutChapter) return "recap";
  return "filters";
}
