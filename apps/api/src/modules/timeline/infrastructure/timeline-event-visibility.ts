import type { TimelineReadingPosition } from "@app/shared";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { EventVisibility, TimelineRevealScope } from "../domain/event-visibility.js";

import { assertNever } from "../../../core/assert-never.js";

export type EventVisibilityWhere = { kind: "every" } | { kind: "subset"; where: EventWhere };

type EventWhere = Prisma.BookTimelineEventWhereInput;

const MATCH_NO_EVENT: EventWhere = { id: { in: [] } };

export function hiddenEventWhere(visibility: EventVisibility): EventWhere {
  const visible = visibleEventWhere(visibility);
  return visible.kind === "every" ? MATCH_NO_EVENT : { NOT: visible.where };
}

export function restrictToVisible({
  visibility,
  where,
}: {
  visibility: EventVisibilityWhere;
  where: EventWhere;
}): EventWhere {
  return visibility.kind === "every" ? where : { AND: [where, visibility.where] };
}

export function unmarkedEventWhere(reveal: TimelineRevealScope): EventVisibilityWhere {
  return withRevealScope({ cleared: { isSpoiler: false }, reveal });
}

export function visibleEventWhere({ reader, reveal }: EventVisibility): EventVisibilityWhere {
  return withRevealScope({ cleared: readerClearedWhere(reader), reveal });
}

function readerClearedWhere(reader: TimelineReadingPosition): EventWhere {
  switch (reader.state) {
    case "comparable":
      return reader.currentPage === null
        ? MATCH_NO_EVENT
        : { isSpoiler: false, pageNumber: { lte: reader.currentPage, not: null } };
    case "finished":
      return { isSpoiler: false };
    case "not_started":
    case "unknown":
      return MATCH_NO_EVENT;
    default:
      return assertNever(reader.state);
  }
}

function withRevealScope({
  cleared,
  reveal,
}: {
  cleared: EventWhere;
  reveal: TimelineRevealScope;
}): EventVisibilityWhere {
  switch (reveal.kind) {
    case "all":
      return { kind: "every" };
    case "line":
      return { kind: "subset", where: { OR: [{ timelineId: reveal.timelineId }, cleared] } };
    case "none":
      return { kind: "subset", where: cleared };
    default:
      return assertNever(reveal);
  }
}
