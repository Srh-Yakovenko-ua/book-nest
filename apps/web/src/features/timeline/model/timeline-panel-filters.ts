import type { FilterDimension } from "@/lib/filters/count-active-dimensions";

import {
  countActiveDimensions,
  filterFieldsDimension,
} from "@/lib/filters/count-active-dimensions";

import type { TimelineEventsFilterState } from "./timeline-events-query";

type TimelinePanelFilterValues = Pick<
  TimelineEventsFilterState,
  "eventType" | "importance" | "unresolved" | "withoutChapter"
>;

const TIMELINE_PANEL_FILTER_DEFAULTS: TimelinePanelFilterValues = {
  eventType: [],
  importance: [],
  unresolved: false,
  withoutChapter: false,
};

const timelinePanelDimension = filterFieldsDimension<TimelinePanelFilterValues>;

const TIMELINE_PANEL_FILTER_DIMENSIONS: readonly FilterDimension<TimelinePanelFilterValues>[] = [
  timelinePanelDimension({ id: "eventType", keys: ["eventType"] }),
  timelinePanelDimension({ id: "importance", keys: ["importance"] }),
  timelinePanelDimension({ id: "unresolved", keys: ["unresolved"] }),
  timelinePanelDimension({ id: "withoutChapter", keys: ["withoutChapter"] }),
];

export function countTimelinePanelFilters(filters: TimelineEventsFilterState): number {
  return countActiveDimensions<TimelinePanelFilterValues>(
    filters,
    TIMELINE_PANEL_FILTER_DEFAULTS,
    TIMELINE_PANEL_FILTER_DIMENSIONS,
  );
}

export function resetTimelinePanelFilters(
  filters: TimelineEventsFilterState,
): TimelineEventsFilterState {
  return { ...filters, ...TIMELINE_PANEL_FILTER_DEFAULTS };
}
