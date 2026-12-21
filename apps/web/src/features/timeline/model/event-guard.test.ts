import type { Nullable, TimelineEventGuard, TimelineEventView } from "@app/shared";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import type {
  EventGuardReason,
  GuardableEvent,
  TimelineEventGrants,
  TimelineGuardScope,
  TimelineReader,
  TimelineRevealGrants,
} from "./event-guard";

import {
  eventGuardReason,
  eventVisibility,
  grantEventReveal,
  GUARD_REASON_LABEL_KEYS,
  NO_REVEAL_GRANTS,
  visibleThreadStatus,
} from "./event-guard";
import {
  makeReadingPosition,
  makeTimelineEventPreview,
  makeTimelineEventView,
} from "./timeline.fixtures";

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

function grantFor(event: GuardableEvent): TimelineEventGrants {
  return grantEventReveal({ event, grants: NO_REVEAL_GRANTS.events });
}

function guardable(overrides: Partial<GuardableEvent> = {}): GuardableEvent {
  return {
    bookId: BOOK_ID,
    id: "event-1",
    isSpoiler: false,
    pageNumber: null,
    timelineId: "line-1",
    updatedAt: "2026-01-01T00:00:00.000Z",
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
    events: grantFor(guardable()),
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
    const scope = scopeFor(READERS.at50, { bulk: null, events: grantFor(marked) });

    expect(eventVisibility({ event: marked, scope })).toEqual({ grant: "event", kind: "revealed" });
    expect(eventVisibility({ event: ahead, scope })).toEqual({ kind: "masked", reason: "future" });
  });

  it("keeps an event grant when the event comes back unchanged", () => {
    const scope = scopeFor(READERS.at50, { bulk: null, events: grantFor(marked) });
    const refetched = guardable({ id: "marked", isSpoiler: true, timelineId: "line-1" });

    expect(eventVisibility({ event: refetched, scope })).toEqual({
      grant: "event",
      kind: "revealed",
    });
  });

  it.each<[string, Partial<GuardableEvent>, EventGuardReason]>([
    ["its spoiler mark changes", { isSpoiler: false }, "unknown"],
    ["its page changes", { pageNumber: 90 }, "manual"],
    ["it moves to another line", { timelineId: "line-2" }, "manual"],
    ["it is edited", { updatedAt: "2026-01-02T00:00:00.000Z" }, "manual"],
  ])("stops honouring an event grant once %s", (_case, change, reason) => {
    const scope = scopeFor(READERS.at50, { bulk: null, events: grantFor(marked) });

    expect(eventVisibility({ event: { ...marked, ...change }, scope })).toEqual({
      kind: "masked",
      reason,
    });
  });

  it("limits a bulk reveal of one line to the events of that line", () => {
    const scope = scopeFor(READERS.at50, {
      bulk: { kind: "line", timelineId: "line-1" },
      events: NO_REVEAL_GRANTS.events,
    });

    expect(eventVisibility({ event: marked, scope })).toEqual({ grant: "bulk", kind: "revealed" });
    expect(eventVisibility({ event: ahead, scope })).toEqual({ kind: "masked", reason: "future" });
  });

  it("reveals every protected event of the book under a bulk reveal of all lines", () => {
    const scope = scopeFor(READERS.at50, {
      bulk: { kind: "all" },
      events: NO_REVEAL_GRANTS.events,
    });

    expect(eventVisibility({ event: marked, scope })).toEqual({ grant: "bulk", kind: "revealed" });
    expect(eventVisibility({ event: ahead, scope })).toEqual({ grant: "bulk", kind: "revealed" });
  });

  it("carries a grant made from the full event over to its preview only while the versions match", () => {
    const full = makeTimelineEventView({ bookId: BOOK_ID, id: "marked", isSpoiler: true });
    const scope = scopeFor(READERS.at50, { bulk: null, events: grantFor(full) });
    const sameVersion = makeTimelineEventPreview({
      bookId: BOOK_ID,
      id: "marked",
      isSpoiler: true,
      updatedAt: full.updatedAt,
    });
    const editedSince = { ...sameVersion, updatedAt: "2026-01-02T00:00:00.000Z" };

    expect(eventVisibility({ event: sameVersion, scope })).toEqual({
      grant: "event",
      kind: "revealed",
    });
    expect(eventVisibility({ event: editedSince, scope })).toEqual({
      kind: "masked",
      reason: "manual",
    });
  });

  it("leaves an unprotected event plainly visible whatever the grants", () => {
    const scope = scopeFor(READERS.at50, {
      bulk: { kind: "all" },
      events: NO_REVEAL_GRANTS.events,
    });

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
    updatedAt: "2026-01-01T00:00:00.000Z",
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
        scope: scopeFor(READERS.finished, {
          bulk: null,
          events: grantFor(guardable({ id: "resolver", isSpoiler: true, pageNumber: 10 })),
        }),
      }),
    ).toBe("resolved");
  });

  it("drops the resolved status once the resolver was edited after the reader revealed it", () => {
    expect(
      visibleThreadStatus({
        event: resolvedBy({
          ...resolverOnPage10,
          isSpoiler: true,
          updatedAt: "2026-01-02T00:00:00.000Z",
        }),
        scope: scopeFor(READERS.finished, {
          bulk: null,
          events: grantFor(guardable({ id: "resolver", isSpoiler: true, pageNumber: 10 })),
        }),
      }),
    ).toBeNull();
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
