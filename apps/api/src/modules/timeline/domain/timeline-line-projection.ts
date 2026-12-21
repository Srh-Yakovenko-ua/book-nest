import { compareAsc } from "date-fns";

import type { TimelineRevealScope } from "./event-visibility.js";

import { assertNever } from "../../../core/assert-never.js";

export type TimelineLineProjection = ReadonlyMap<string, TimelineLinePresentation>;

export type TimelineLineState = {
  createdAt: Date;
  hasHiddenEvents: boolean;
  id: string;
  position: number;
};

type TimelineLinePresentation = {
  exposed: boolean;
  slot: number;
};

const FIRST_SLOT = 1;

export function exposedLineIds(projection: TimelineLineProjection): string[] {
  return [...projection].flatMap(([lineId, presentation]) =>
    presentation.exposed ? [lineId] : [],
  );
}

export function projectTimelineLines({
  lines,
  reveal,
}: {
  lines: readonly TimelineLineState[];
  reveal: TimelineRevealScope;
}): TimelineLineProjection {
  return new Map(
    [...lines]
      .sort(compareSlotOrder)
      .map((line, index) => [
        line.id,
        { exposed: isLineExposed({ line, reveal }), slot: FIRST_SLOT + index },
      ]),
  );
}

function compareSlotOrder(left: TimelineLineState, right: TimelineLineState): number {
  if (left.position !== right.position) {
    return left.position - right.position;
  }
  const byCreatedAt = compareAsc(left.createdAt, right.createdAt);
  if (byCreatedAt !== 0) {
    return byCreatedAt;
  }
  if (left.id === right.id) {
    return 0;
  }
  return left.id < right.id ? -1 : 1;
}

function isLineExposed({
  line,
  reveal,
}: {
  line: TimelineLineState;
  reveal: TimelineRevealScope;
}): boolean {
  switch (reveal.kind) {
    case "all":
      return true;
    case "line":
      return reveal.timelineId === line.id || !line.hasHiddenEvents;
    case "none":
      return !line.hasHiddenEvents;
    default:
      return assertNever(reveal);
  }
}
