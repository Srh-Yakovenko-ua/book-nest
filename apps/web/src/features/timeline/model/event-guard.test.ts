import type { Nullable, TimelineEventGuard, TimelineEventView } from "@app/shared";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import type {
  EventGuardReason,
  GuardableEvent,
  TimelineGuardScope,
  TimelineReader,
  TimelineRevealGrants,
} from "./event-guard";

import {
  eventGuardReason,
  eventVisibility,
  GUARD_REASON_LABEL_KEYS,
  NO_REVEAL_GRANTS,
  visibleThreadStatus,
} from "./event-guard";
import { makeReadingPosition, makeTimelineEventView } from "./timeline.fixtures";

type ResolvableEvent = Pick<
  TimelineEventView,
  "resolvedByEventId" | "resolvedByGuard" | "threadStatus"
>;

const BOOK_ID = "book-1";

const READERS = {
  at50: { currentPage: 50, state: "comparable" },
  dnf50: makeReadingPosition({
    currentPage: 50,
    isDnf: true,
    positionKnown: true,
    state: "comparable",
  }),
  finished: { currentPage: null, state: "finished" },
  notStarted: { currentPage: null, state: "not_started" },
  unknown: { currentPage: null, state: "unknown" },
} as const satisfies Record<string, TimelineReader>;

function guardable(overrides: Partial<GuardableEvent> = {}): GuardableEvent {
  return {
    bookId: BOOK_ID,
    id: "event-1",
    isSpoiler: false,
    pageNumber: null,
    timelineId: "line-1",
    ...overrides,
  };
}

function scopeFor(
  reader: TimelineReader,
  grants: TimelineRevealGrants = NO_REVEAL_GRANTS,
): TimelineGuardScope {
  return { bookId: BOOK_ID, grants, reader };
}

const translate = createTranslator({ locale: "uk", messages });

describe("eventGuardReason by reader state", () => {
  it.each<[string, TimelineReader, Partial<GuardableEvent>, Nullable<EventGuardReason>]>([
    ["comparable p50, unmarked p50", READERS.at50, { pageNumber: 50 }, null],
    ["comparable p50, unmarked p51", READERS.at50, { pageNumber: 51 }, "future"],
    ["comparable p50, unmarked without a page", READERS.at50, {}, "unknown"],
    ["comparable p50, marked p10", READERS.at50, { isSpoiler: true, pageNumber: 10 }, "manual"],
    ["comparable p50, marked p90", READERS.at50, { isSpoiler: true, pageNumber: 90 }, "manual"],
    ["comparable p50, marked without a page", READERS.at50, { isSpoiler: true }, "manual"],
    ["DNF p50, unmarked p50", READERS.dnf50, { pageNumber: 50 }, null],
    ["DNF p50, unmarked p51", READERS.dnf50, { pageNumber: 51 }, "future"],
    ["DNF p50, unmarked without a page", READERS.dnf50, {}, "unknown"],
    ["DNF p50, marked p10", READERS.dnf50, { isSpoiler: true, pageNumber: 10 }, "manual"],
    ["finished, unmarked p900", READERS.finished, { pageNumber: 900 }, null],
    ["finished, unmarked without a page", READERS.finished, {}, null],
    ["finished, marked p10", READERS.finished, { isSpoiler: true, pageNumber: 10 }, "manual"],
    ["finished, marked without a page", READERS.finished, { isSpoiler: true }, "manual"],
    ["not started, unmarked p1", READERS.notStarted, { pageNumber: 1 }, "future"],
    ["not started, unmarked without a page", READERS.notStarted, {}, "future"],
    ["not started, marked p1", READERS.notStarted, { isSpoiler: true, pageNumber: 1 }, "manual"],
    ["unknown, unmarked p1", READERS.unknown, { pageNumber: 1 }, "unknown"],
    ["unknown, unmarked without a page", READERS.unknown, {}, "unknown"],
    ["unknown, marked p900", READERS.unknown, { isSpoiler: true, pageNumber: 900 }, "manual"],
  ])("%s", (_case, reader, event, expected) => {
    expect(eventGuardReason({ event: guardable(event), scope: scopeFor(reader) })).toBe(expected);
  });

  it("does not compare a chapter in place of a missing page", () => {
    const event = makeTimelineEventView({ chapter: "Розділ 1", pageNumber: null });

    expect(eventGuardReason({ event, scope: scopeFor(READERS.at50) })).toBe("unknown");
  });

  it("names each reason with its own gate copy", () => {
    expect(translate(GUARD_REASON_LABEL_KEYS.manual)).toBe(messages.common.spoiler.hidden);
    expect(translate(GUARD_REASON_LABEL_KEYS.future)).toBe(messages.timeline.guarded.future);
    expect(translate(GUARD_REASON_LABEL_KEYS.unknown)).toBe(messages.timeline.guarded.unknown);
  });
});

describe("eventVisibility book scope", () => {
  const everything: TimelineRevealGrants = {
    bulk: { kind: "all" },
    eventIds: new Set(["event-1"]),
  };

  it.each<[string, Nullable<string>]>([
    ["a preview without a book", null],
    ["an event of another book", "book-2"],
  ])("masks %s even when every grant is active", (_case, bookId) => {
    const scope = scopeFor(READERS.finished, everything);

    expect(eventVisibility({ event: guardable({ bookId }), scope })).toMatchObject({
      kind: "masked",
    });
  });
});

describe("eventVisibility reveal grants", () => {
  const marked = guardable({ id: "marked", isSpoiler: true, timelineId: "line-1" });
  const ahead = guardable({ id: "ahead", pageNumber: 90, timelineId: "line-2" });

  it("reveals exactly the event the reader named", () => {
    const scope = scopeFor(READERS.at50, { bulk: null, eventIds: new Set(["marked"]) });

    expect(eventVisibility({ event: marked, scope })).toEqual({ grant: "event", kind: "revealed" });
    expect(eventVisibility({ event: ahead, scope })).toEqual({ kind: "masked", reason: "future" });
  });

  it("limits a bulk reveal of one line to the events of that line", () => {
    const scope = scopeFor(READERS.at50, {
      bulk: { kind: "line", timelineId: "line-1" },
      eventIds: new Set(),
    });

    expect(eventVisibility({ event: marked, scope })).toEqual({ grant: "bulk", kind: "revealed" });
    expect(eventVisibility({ event: ahead, scope })).toEqual({ kind: "masked", reason: "future" });
  });

  it("reveals every protected event of the book under a bulk reveal of all lines", () => {
    const scope = scopeFor(READERS.at50, { bulk: { kind: "all" }, eventIds: new Set() });

    expect(eventVisibility({ event: marked, scope })).toEqual({ grant: "bulk", kind: "revealed" });
    expect(eventVisibility({ event: ahead, scope })).toEqual({ grant: "bulk", kind: "revealed" });
  });

  it("leaves an unprotected event plainly visible whatever the grants", () => {
    const scope = scopeFor(READERS.at50, { bulk: { kind: "all" }, eventIds: new Set() });

    expect(eventVisibility({ event: guardable({ pageNumber: 10 }), scope })).toEqual({
      kind: "visible",
    });
  });
});

describe("visibleThreadStatus", () => {
  function resolvedBy(resolver: Nullable<TimelineEventGuard>): ResolvableEvent {
    return { resolvedByEventId: "resolver", resolvedByGuard: resolver, threadStatus: "resolved" };
  }

  const resolverOnPage10: TimelineEventGuard = {
    bookId: BOOK_ID,
    isSpoiler: false,
    pageNumber: 10,
    timelineId: "line-1",
  };

  it("drops the resolved status when the resolver cannot be checked", () => {
    expect(
      visibleThreadStatus({ event: resolvedBy(null), scope: scopeFor(READERS.at50) }),
    ).toBeNull();
  });

  it("shows the resolved status when the resolver is visible", () => {
    expect(
      visibleThreadStatus({
        event: resolvedBy(resolverOnPage10),
        scope: scopeFor(READERS.at50),
      }),
    ).toBe("resolved");
  });

  it("drops the resolved status when the resolver is marked as a spoiler", () => {
    expect(
      visibleThreadStatus({
        event: resolvedBy({ ...resolverOnPage10, isSpoiler: true }),
        scope: scopeFor(READERS.finished),
      }),
    ).toBeNull();
  });

  it("drops the resolved status when the resolver lies beyond the reading position", () => {
    expect(
      visibleThreadStatus({
        event: resolvedBy({ ...resolverOnPage10, pageNumber: 51 }),
        scope: scopeFor(READERS.at50),
      }),
    ).toBeNull();
  });

  it("shows the resolved status once the reader reveals the resolver", () => {
    expect(
      visibleThreadStatus({
        event: resolvedBy({ ...resolverOnPage10, isSpoiler: true }),
        scope: scopeFor(READERS.finished, { bulk: null, eventIds: new Set(["resolver"]) }),
      }),
    ).toBe("resolved");
  });

  it("keeps an open thread open", () => {
    expect(
      visibleThreadStatus({
        event: { resolvedByEventId: null, resolvedByGuard: null, threadStatus: "open" },
        scope: scopeFor(READERS.unknown),
      }),
    ).toBe("open");
  });
});
