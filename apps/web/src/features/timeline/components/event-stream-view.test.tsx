import "@testing-library/jest-dom/vitest";

import type { TimelineEventView } from "@app/shared";
import type { ComponentProps } from "react";

import { describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent } from "@/test-utils";

import type {
  TimelineGuardScope,
  TimelineReader,
  TimelineRevealGrants,
} from "../model/event-guard";

import { grantEventReveal, NO_REVEAL_GRANTS } from "../model/event-guard";
import { makeTimelineEventView } from "../model/timeline.fixtures";
import { EventStreamView } from "./event-stream-view";

type StreamProps = ComponentProps<typeof EventStreamView>;

const GUARDED = messages.timeline.guarded;

const FINISHED_READER: TimelineReader = { currentPage: null, state: "finished" };

function grantsRevealing(event: TimelineEventView): TimelineRevealGrants {
  return { bulk: null, events: grantEventReveal({ event, grants: NO_REVEAL_GRANTS.events }) };
}

function guardOf(
  reader: TimelineReader,
  grants: TimelineRevealGrants = NO_REVEAL_GRANTS,
): TimelineGuardScope {
  return { bookId: "book-1", grants, reader };
}

function readingAt(page: number, grants: TimelineRevealGrants = NO_REVEAL_GRANTS) {
  return guardOf({ currentPage: page, state: "comparable" }, grants);
}

function renderStream(overrides: Partial<StreamProps> = {}) {
  const props: StreamProps = {
    events: [makeTimelineEventView()],
    guard: guardOf(FINISHED_READER),
    hasNextPage: false,
    isAllLines: true,
    onOpenEvent: vi.fn(),
    revealHandlers: { focusToggled: vi.fn(), hide: vi.fn(), reveal: vi.fn() },
    sort: "book_order",
    ...overrides,
  };
  return { ...renderWithProviders(<EventStreamView {...props} />), props };
}

describe("EventStreamView chapter grouping", () => {
  it("groups the book order by chapter without repeating a chapter across api pages", () => {
    renderStream({
      events: [
        makeTimelineEventView({ chapter: "Розділ 1", id: "a", title: "Подія A" }),
        makeTimelineEventView({ chapter: "Розділ 2", id: "b", title: "Подія Б" }),
        makeTimelineEventView({ chapter: "Розділ 2", id: "c", title: "Подія В" }),
        makeTimelineEventView({ chapter: "Розділ 3", id: "d", title: "Подія Г" }),
      ],
    });

    expect(screen.getAllByText("Розділ 2")).toHaveLength(1);
    expect(screen.getByText("Розділ 1")).toBeInTheDocument();
    expect(screen.getByText("Розділ 3")).toBeInTheDocument();
  });

  it("labels the chapterless group", () => {
    renderStream({ events: [makeTimelineEventView({ chapter: null })] });

    expect(screen.getByText("Без зазначеного розділу")).toBeInTheDocument();
  });

  it("does not group by chapter outside the book order", () => {
    renderStream({ events: [makeTimelineEventView({ chapter: null })], sort: "newest" });

    expect(screen.queryByText("Без зазначеного розділу")).not.toBeInTheDocument();
  });

  it("derives no chapter header from a protected event", () => {
    renderStream({
      events: [
        makeTimelineEventView({ chapter: "Розділ 1", id: "a", pageNumber: 10 }),
        makeTimelineEventView({ chapter: "Смерть наставника", id: "ahead", pageNumber: 90 }),
      ],
      guard: readingAt(20),
    });

    expect(screen.getByText("Розділ 1")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Смерть наставника");
  });
});

describe("EventStreamView story time dividers", () => {
  it("shows a divider before the first story time and on every change", () => {
    renderStream({
      events: [
        makeTimelineEventView({ id: "a", storyTime: "День перший", title: "Подія A" }),
        makeTimelineEventView({ id: "b", storyTime: "День перший", title: "Подія Б" }),
        makeTimelineEventView({ id: "c", storyTime: "День другий", title: "Подія В" }),
      ],
      isAllLines: false,
      sort: "timeline_order",
    });

    expect(screen.getAllByText("День перший")).toHaveLength(1);
    expect(screen.getAllByText("День другий")).toHaveLength(1);
  });

  it("keeps story time dividers out of the all-lines stream", () => {
    renderStream({
      events: [makeTimelineEventView({ storyTime: "День перший" })],
      isAllLines: true,
      sort: "timeline_order",
    });

    expect(screen.getByText("День перший")).toBeInTheDocument();
    expect(screen.getAllByText("День перший")).toHaveLength(1);
  });

  it("never shows story time dividers outside the timeline order", () => {
    renderStream({
      events: [makeTimelineEventView({ storyTime: "День перший" })],
      isAllLines: false,
      sort: "importance",
    });

    expect(screen.getAllByText("День перший")).toHaveLength(1);
  });

  it("derives no story time divider from a protected event", () => {
    renderStream({
      events: [
        makeTimelineEventView({ id: "a", pageNumber: 10, storyTime: "День перший" }),
        makeTimelineEventView({ id: "ahead", pageNumber: 90, storyTime: "Ніч зради" }),
      ],
      guard: readingAt(20),
      isAllLines: false,
      sort: "timeline_order",
    });

    expect(screen.getByText("День перший")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Ніч зради");
  });
});

describe("EventStreamView reading marker", () => {
  const readingEvents = [
    makeTimelineEventView({ id: "a", pageNumber: 10, title: "Пролог" }),
    makeTimelineEventView({ id: "b", pageNumber: 30, title: "Кульмінація" }),
  ];

  it("marks the reading position before the first event ahead", () => {
    renderStream({ events: readingEvents, guard: readingAt(25) });

    expect(screen.getByText("Ви тут · стор. 25")).toBeInTheDocument();
  });

  it("keeps the marker out of the sorts that are not the book order", () => {
    renderStream({ events: readingEvents, guard: readingAt(25), sort: "newest" });

    expect(screen.queryByText("Ви тут · стор. 25")).not.toBeInTheDocument();
  });

  it("closes the stream with the marker when every page is loaded", () => {
    renderStream({ events: readingEvents, guard: readingAt(100), hasNextPage: false });

    expect(screen.getByText("Ви тут · стор. 100")).toBeInTheDocument();
  });

  it("does not fake a marker at the loaded end while more pages exist", () => {
    renderStream({ events: readingEvents, guard: readingAt(100), hasNextPage: true });

    expect(screen.queryByText("Ви тут · стор. 100")).not.toBeInTheDocument();
  });

  it("stays away while the reading position is unknown", () => {
    renderStream({
      events: readingEvents,
      guard: guardOf({ currentPage: null, state: "unknown" }),
    });

    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });

  it("does not place the marker by the page of a manually hidden event", () => {
    renderStream({
      events: [
        makeTimelineEventView({ id: "a", pageNumber: 10 }),
        makeTimelineEventView({ id: "marked", isSpoiler: true, pageNumber: 90 }),
      ],
      guard: readingAt(25),
      hasNextPage: true,
    });

    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  });
});

describe("EventStreamView spoiler protection", () => {
  it("gates an event ahead of the reading position and leaks none of its content", () => {
    renderStream({
      events: [
        makeTimelineEventView({
          chapter: "Розділ 9",
          id: "ahead",
          location: "Цинтра",
          pageNumber: 90,
          summary: "Хтось помирає",
          timelineName: "Флешбеки",
          title: "Таємне вбивство",
        }),
      ],
      guard: readingAt(20),
      isAllLines: true,
    });

    expect(screen.getByText(GUARDED.future)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Таємне вбивство" })).not.toBeInTheDocument();
    for (const hidden of ["Таємне вбивство", "Хтось помирає", "Розділ 9", "Цинтра", "Флешбеки"]) {
      expect(document.body).not.toHaveTextContent(hidden);
    }
  });

  it("gates a manual spoiler even behind the reading position", () => {
    renderStream({
      events: [
        makeTimelineEventView({ isSpoiler: true, pageNumber: 10, title: "Таємне вбивство" }),
      ],
      guard: readingAt(200),
    });

    expect(screen.getByText(messages.common.spoiler.hidden)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Таємне вбивство");
  });

  it("keeps the summary and context of a manually hidden event hidden", () => {
    renderStream({
      events: [
        makeTimelineEventView({
          chapter: "Розділ 9",
          isSpoiler: true,
          summary: "Хтось помирає",
          timelineName: "Флешбеки",
        }),
      ],
      guard: readingAt(20),
      isAllLines: true,
      sort: "timeline_order",
    });

    expect(screen.queryByText("Хтось помирає")).not.toBeInTheDocument();
    expect(screen.queryByText("Флешбеки")).not.toBeInTheDocument();
    expect(screen.queryByText("Розділ 9")).not.toBeInTheDocument();
  });

  it("gives a future manual spoiler the single manual label", () => {
    renderStream({
      events: [makeTimelineEventView({ isSpoiler: true, pageNumber: 90 })],
      guard: readingAt(20),
    });

    expect(screen.getByText(messages.common.spoiler.hidden)).toBeInTheDocument();
    expect(screen.queryByText(GUARDED.future)).not.toBeInTheDocument();
  });

  it("gates an event without a page while the position is comparable", () => {
    renderStream({
      events: [makeTimelineEventView({ pageNumber: null, title: "Таємне вбивство" })],
      guard: readingAt(20),
    });

    expect(screen.getByText(GUARDED.unknown)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Таємне вбивство");
  });

  it("asks the owner to reveal a guarded event", async () => {
    const { props } = renderStream({
      events: [makeTimelineEventView({ id: "ahead", pageNumber: 90 })],
      guard: readingAt(20),
    });

    await userEvent.click(screen.getByRole("button", { name: GUARDED.reveal }));

    expect(props.revealHandlers.reveal).toHaveBeenCalledWith("ahead");
  });

  it("shows exactly the event revealed by name and keeps its neighbour gated", () => {
    const ahead = makeTimelineEventView({ id: "ahead", pageNumber: 90, title: "Таємне вбивство" });
    renderStream({
      events: [
        ahead,
        makeTimelineEventView({ id: "later", pageNumber: 95, title: "Зрада короля" }),
      ],
      guard: readingAt(20, grantsRevealing(ahead)),
    });

    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Зрада короля");
    expect(screen.getAllByRole("button", { name: GUARDED.reveal })).toHaveLength(1);
  });

  it("hides a revealed event again through its own hide control", async () => {
    const ahead = makeTimelineEventView({ id: "ahead", pageNumber: 90 });
    const { props } = renderStream({
      events: [ahead],
      guard: readingAt(20, grantsRevealing(ahead)),
    });

    await userEvent.click(screen.getByRole("button", { name: GUARDED.hide }));

    expect(props.revealHandlers.hide).toHaveBeenCalledWith("ahead");
  });

  it("offers no per-event hide while every event is revealed in bulk", () => {
    const ahead = makeTimelineEventView({ id: "ahead", pageNumber: 90, title: "Таємне вбивство" });
    renderStream({
      events: [ahead],
      guard: readingAt(20, { ...grantsRevealing(ahead), bulk: { kind: "all" } }),
    });

    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: GUARDED.hide })).not.toBeInTheDocument();
  });

  it("withholds the resolved badge while the resolving event is protected", () => {
    renderStream({
      events: [
        makeTimelineEventView({
          resolvedByEventId: "resolver",
          resolvedByGuard: {
            bookId: "book-1",
            isSpoiler: true,
            pageNumber: 5,
            timelineId: "line-1",
            updatedAt: "2026-01-01T00:00:00.000Z",
          },
          threadStatus: "resolved",
          title: "Хто вбив старосту",
        }),
      ],
    });

    expect(screen.getByRole("button", { name: "Хто вбив старосту" })).toBeInTheDocument();
    expect(screen.queryByText(messages.timeline.thread.resolved)).not.toBeInTheDocument();
  });
});
