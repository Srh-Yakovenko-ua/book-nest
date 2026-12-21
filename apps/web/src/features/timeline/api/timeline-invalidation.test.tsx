import type { CreatedEventRelationView } from "@app/shared";

import { QueryClient } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bookKeys } from "@/features/books/api/book-keys";
import { queryClientWrapper } from "@/test-query-cache";

import type { TimelineProjection } from "../model/timeline-projection";

import {
  makeTimelineEventPreview,
  makeTimelineEventView,
  makeTimelineListView,
  makeTimelineView,
} from "../model/timeline.fixtures";
import { timelineKeys } from "./timeline-keys";
import { useCreateEventRelation } from "./use-create-event-relation";
import { useReorderTimelineEvent } from "./use-reorder-timeline-event";
import { useReorderTimelines } from "./use-reorder-timelines";
import { useUpdateTimeline } from "./use-update-timeline";
import { useUpdateTimelineEvent } from "./use-update-timeline-event";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const EVENT_IDS = {
  source: "11111111-1111-4111-8111-111111111111",
  target: "22222222-2222-4222-8222-222222222222",
  unrelated: "33333333-3333-4333-8333-333333333333",
} as const;

const LINE_IDS = {
  first: "55555555-5555-4555-8555-555555555555",
  second: "66666666-6666-4666-8666-666666666666",
} as const;

const READER_PROGRESS: TimelineProjection["reader"] = {
  currentPage: 120,
  pagesCount: 320,
  readingStatus: "reading",
};

const PROJECTIONS = {
  hidden: { bulk: null, reader: READER_PROGRESS },
  revealed: { bulk: { kind: "all" }, reader: READER_PROGRESS },
} satisfies Record<string, TimelineProjection>;

const SEEDED_KEYS = {
  bookDetail: bookKeys.detail(BOOK_ID),
  events: timelineKeys.events(BOOK_ID),
  overview: timelineKeys.overview(BOOK_ID),
  sourceEvent: timelineKeys.eventView(EVENT_IDS.source, PROJECTIONS.hidden),
  summary: timelineKeys.summary(BOOK_ID),
  targetEvent: timelineKeys.eventView(EVENT_IDS.target, PROJECTIONS.revealed),
  timelines: timelineKeys.timelinesView(BOOK_ID, PROJECTIONS.hidden),
  unrelatedEvent: timelineKeys.eventView(EVENT_IDS.unrelated, PROJECTIONS.hidden),
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("timeline cache freshness after timeline mutations", () => {
  it("invalidates the event details when a line is renamed", async () => {
    fetchMock.mockResolvedValue(jsonResponse(makeTimelineView({ name: "Second age" })));
    const client = seededClient();
    const { result } = renderHook(() => useUpdateTimeline(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        input: { name: "Second age" },
        timelineId: "line-1",
      }),
    );

    expect(invalidationByKey(client)).toMatchObject({
      sourceEvent: true,
      targetEvent: true,
      unrelatedEvent: true,
    });
  });

  it("refreshes the events but leaves the lines, summary, overview and book detail fresh after an event reorder", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(makeTimelineEventView({ bookId: BOOK_ID, id: EVENT_IDS.source })),
    );
    const client = seededClient();
    const { result } = renderHook(() => useReorderTimelineEvent(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        eventId: EVENT_IDS.source,
        input: {
          afterEventId: EVENT_IDS.target,
          expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
          scope: "timeline",
        },
      }),
    );

    expect(invalidationByKey(client)).toMatchObject({
      bookDetail: false,
      events: true,
      overview: false,
      summary: false,
      timelines: false,
    });
  });

  it("refreshes the lines after an event edit, since its protection can hide a line name", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        makeTimelineEventView({ bookId: BOOK_ID, id: EVENT_IDS.source, isSpoiler: true }),
      ),
    );
    const client = seededClient();
    const { result } = renderHook(() => useUpdateTimelineEvent(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        eventId: EVENT_IDS.source,
        input: { isSpoiler: true },
      }),
    );

    expect(invalidationByKey(client)).toMatchObject({
      events: true,
      overview: true,
      timelines: true,
    });
  });

  it("invalidates only the two linked event details when a relation is created", async () => {
    const createdRelation = {
      createdAt: "2026-01-01T00:00:00.000Z",
      id: "44444444-4444-4444-8444-444444444444",
      relationType: "related",
      sourceEventId: EVENT_IDS.source,
      target: makeTimelineEventPreview({ id: EVENT_IDS.target }),
      targetEventId: EVENT_IDS.target,
    } satisfies CreatedEventRelationView;
    fetchMock.mockResolvedValue(jsonResponse(createdRelation));
    const client = seededClient();
    const { result } = renderHook(() => useCreateEventRelation(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        eventId: EVENT_IDS.source,
        input: { relationType: "related", targetEventId: EVENT_IDS.target },
      }),
    );

    expect(invalidationByKey(client)).toEqual({
      bookDetail: false,
      events: false,
      overview: false,
      sourceEvent: true,
      summary: false,
      targetEvent: true,
      timelines: false,
      unrelatedEvent: false,
    });
  });
});

describe("timeline list cache after a line reorder", () => {
  it("keeps names a revealed view knows and leaks none into the hidden view", async () => {
    const hiddenKey = timelineKeys.timelinesView(BOOK_ID, PROJECTIONS.hidden);
    const revealedKey = timelineKeys.timelinesView(BOOK_ID, PROJECTIONS.revealed);
    const first = makeTimelineView({ id: LINE_IDS.first, position: 0 });
    const hiddenSecond = makeTimelineView({
      colorKey: null,
      description: null,
      id: LINE_IDS.second,
      isDefault: false,
      name: null,
      position: 1,
      slot: 2,
    });
    const revealedSecond = makeTimelineView({
      ...hiddenSecond,
      colorKey: "sky",
      description: "Спогади героя",
      name: "Флешбеки",
    });
    fetchMock.mockResolvedValue(
      jsonResponse(
        makeTimelineListView({
          timelines: [
            { ...hiddenSecond, position: 0 },
            { ...first, position: 1 },
          ],
        }),
      ),
    );
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    client.setQueryData(hiddenKey, makeTimelineListView({ timelines: [first, hiddenSecond] }));
    client.setQueryData(revealedKey, makeTimelineListView({ timelines: [first, revealedSecond] }));
    const { result } = renderHook(() => useReorderTimelines(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        input: {
          beforeTimelineId: LINE_IDS.first,
          expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
          timelineId: LINE_IDS.second,
        },
      }),
    );

    expect(client.getQueryData(revealedKey)).toEqual({
      timelines: [
        { ...revealedSecond, position: 0 },
        { ...first, position: 1 },
      ],
    });
    expect(client.getQueryData(hiddenKey)).toEqual({
      timelines: [
        { ...hiddenSecond, position: 0 },
        { ...first, position: 1 },
      ],
    });
  });

  it("drops a name the hidden view cached once the server hides it, and refreshes only the revealed view", async () => {
    const hiddenKey = timelineKeys.timelinesView(BOOK_ID, PROJECTIONS.hidden);
    const revealedKey = timelineKeys.timelinesView(BOOK_ID, PROJECTIONS.revealed);
    const first = makeTimelineView({
      description: "Головна історія",
      id: LINE_IDS.first,
      position: 0,
    });
    const second = makeTimelineView({
      id: LINE_IDS.second,
      isDefault: false,
      name: "Флешбеки",
      position: 1,
      slot: 2,
    });
    const firstNowHidden = { ...first, colorKey: null, description: null, name: null };
    fetchMock.mockResolvedValue(
      jsonResponse(
        makeTimelineListView({
          timelines: [
            { ...second, position: 0 },
            { ...firstNowHidden, position: 1 },
          ],
        }),
      ),
    );
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    client.setQueryData(hiddenKey, makeTimelineListView({ timelines: [first, second] }));
    client.setQueryData(revealedKey, makeTimelineListView({ timelines: [first, second] }));
    const { result } = renderHook(() => useReorderTimelines(), {
      wrapper: queryClientWrapper(client),
    });

    await act(() =>
      result.current.mutateAsync({
        bookId: BOOK_ID,
        input: {
          beforeTimelineId: LINE_IDS.first,
          expectedUpdatedAt: "2026-01-01T00:00:00.000Z",
          timelineId: LINE_IDS.second,
        },
      }),
    );

    expect(client.getQueryData(hiddenKey)).toEqual({
      timelines: [
        { ...second, position: 0 },
        { ...firstNowHidden, position: 1 },
      ],
    });
    expect(client.getQueryData(revealedKey)).toEqual({
      timelines: [
        { ...second, position: 0 },
        { ...first, position: 1 },
      ],
    });
    expect(isInvalidated(client, hiddenKey)).toBe(false);
    expect(isInvalidated(client, revealedKey)).toBe(true);
  });
});

function invalidationByKey(client: QueryClient): Record<keyof typeof SEEDED_KEYS, boolean> {
  return {
    bookDetail: isInvalidated(client, SEEDED_KEYS.bookDetail),
    events: isInvalidated(client, SEEDED_KEYS.events),
    overview: isInvalidated(client, SEEDED_KEYS.overview),
    sourceEvent: isInvalidated(client, SEEDED_KEYS.sourceEvent),
    summary: isInvalidated(client, SEEDED_KEYS.summary),
    targetEvent: isInvalidated(client, SEEDED_KEYS.targetEvent),
    timelines: isInvalidated(client, SEEDED_KEYS.timelines),
    unrelatedEvent: isInvalidated(client, SEEDED_KEYS.unrelatedEvent),
  };
}

function isInvalidated(client: QueryClient, key: readonly unknown[]): boolean {
  return client.getQueryState(key)?.isInvalidated === true;
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

function seededClient(): QueryClient {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  for (const key of Object.values(SEEDED_KEYS)) client.setQueryData(key, { marker: key });
  return client;
}
