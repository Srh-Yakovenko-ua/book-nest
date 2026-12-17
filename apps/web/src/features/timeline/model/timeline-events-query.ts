import type {
  Nullable,
  TimelineEventSort,
  TimelineEventType,
  TimelineImportance,
} from "@app/shared";

import type { TimelineEventsControllerListEventsParams } from "@/shared/api/generated/model";

export type TimelineEventsFilterState = {
  eventType: TimelineEventType[];
  importance: TimelineImportance[];
  recap: boolean;
  search: string;
  sort: TimelineEventSort;
  timelineId: Nullable<string>;
  unresolved: boolean;
  withoutChapter: boolean;
};

type TimelineEventCriteria = { hasFilters: boolean; hasSearch: boolean };

export function createFilterState(timelineId: Nullable<string>): TimelineEventsFilterState {
  return {
    eventType: [],
    importance: [],
    recap: false,
    search: "",
    sort: defaultEventSort(timelineId),
    timelineId,
    unresolved: false,
    withoutChapter: false,
  };
}

export function defaultEventSort(timelineId: Nullable<string>): TimelineEventSort {
  return timelineId === null ? "book_order" : "timeline_order";
}

export const ALL_LINES_SORT_OPTIONS: readonly TimelineEventSort[] = [
  "book_order",
  "importance",
  "newest",
  "oldest",
];

export const LINE_SORT_OPTIONS: readonly TimelineEventSort[] = [
  "timeline_order",
  "book_order",
  "importance",
  "newest",
  "oldest",
];

export function eventCriteriaOf(state: TimelineEventsFilterState): TimelineEventCriteria {
  return {
    hasFilters: hasEventFacets(state) || state.withoutChapter || state.recap,
    hasSearch: state.search.trim().length > 0,
  };
}

export function hasActiveEventFilters(state: TimelineEventsFilterState): boolean {
  const { hasFilters, hasSearch } = eventCriteriaOf(state);
  return hasFilters || hasSearch;
}

export function hasEventFacets(state: TimelineEventsFilterState): boolean {
  return state.eventType.length > 0 || state.importance.length > 0 || state.unresolved;
}

export function normalizeSortForMode(
  sort: TimelineEventSort,
  isAllLines: boolean,
): TimelineEventSort {
  const options = sortOptionsForMode(isAllLines);
  if (options.includes(sort)) return sort;
  return isAllLines ? "book_order" : "timeline_order";
}

export function sortForModeChange({
  nextTimelineId,
  previousTimelineId,
  sort,
}: {
  nextTimelineId: Nullable<string>;
  previousTimelineId: Nullable<string>;
  sort: TimelineEventSort;
}): TimelineEventSort {
  if (sort === defaultEventSort(previousTimelineId)) return defaultEventSort(nextTimelineId);
  return normalizeSortForMode(sort, nextTimelineId === null);
}

export function sortOptionsForMode(isAllLines: boolean): readonly TimelineEventSort[] {
  return isAllLines ? ALL_LINES_SORT_OPTIONS : LINE_SORT_OPTIONS;
}

export function toApiParams(
  state: TimelineEventsFilterState,
  pageNumber: number,
): TimelineEventsControllerListEventsParams {
  const search = state.search.trim();

  return {
    pageNumber,
    sort: state.sort,
    ...(state.timelineId === null ? {} : { timelineId: state.timelineId }),
    ...(search.length === 0 ? {} : { search }),
    ...(state.eventType.length === 0 ? {} : { eventType: state.eventType }),
    ...(state.importance.length === 0 ? {} : { importance: state.importance }),
    ...(state.unresolved ? { unresolved: "true" } : {}),
    ...(state.withoutChapter ? { withoutChapter: "true" } : {}),
    ...(state.recap ? { recap: "true" } : {}),
  };
}
