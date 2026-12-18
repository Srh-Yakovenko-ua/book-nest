import { describe, expect, it } from "vitest";

import type { TimelineEventsFilterState } from "./timeline-events-query";

import { createFilterState } from "./timeline-events-query";
import { timelineReorderAvailability } from "./timeline-reorder";

function availability(
  overrides: Partial<TimelineEventsFilterState> = {},
  { isCurrentList = true }: { isCurrentList?: boolean } = {},
) {
  return timelineReorderAvailability({
    filters: { ...createFilterState(null), ...overrides },
    isCurrentList,
  });
}

describe("timelineReorderAvailability", () => {
  it("reorders across the book in the book order", () => {
    expect(availability()).toEqual({ kind: "allowed", scope: "book" });
  });

  it("reorders inside the line in the internal line order", () => {
    expect(availability({ sort: "timeline_order", timelineId: "line-1" })).toEqual({
      kind: "allowed",
      scope: "timeline",
    });
  });

  it("blocks a list that still shows the previous criteria", () => {
    const staleLine = availability(
      { sort: "timeline_order", timelineId: "line-1" },
      { isCurrentList: false },
    );

    expect(staleLine).toEqual({ kind: "blocked", reason: "stale" });
  });

  it.each([["newest"], ["oldest"], ["importance"]] as const)(
    "blocks the %s sort because it is not a manual order",
    (sort) => {
      expect(availability({ sort })).toEqual({ kind: "blocked", reason: "sort" });
    },
  );

  it.each<{ filter: string; overrides: Partial<TimelineEventsFilterState> }>([
    { filter: "a recap filter", overrides: { recap: true } },
    { filter: "a search", overrides: { search: "дракон" } },
  ])("blocks the book order narrowed by $filter because of the filters", ({ overrides }) => {
    expect(availability(overrides)).toEqual({ kind: "blocked", reason: "filters" });
  });
});
