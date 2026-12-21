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
import { EventListView } from "./event-list-view";

type ListProps = ComponentProps<typeof EventListView>;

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

function renderList(overrides: Partial<ListProps> = {}) {
  const props: ListProps = {
    events: [makeTimelineEventView()],
    guard: guardOf(FINISHED_READER),
    isAllLines: true,
    onOpenEvent: vi.fn(),
    revealHandlers: { focusToggled: vi.fn(), hide: vi.fn(), reveal: vi.fn() },
    ...overrides,
  };
  return { ...renderWithProviders(<EventListView {...props} />), props };
}

describe("EventListView", () => {
  it("heads the dense grid with the canonical columns", () => {
    renderList();

    expect(screen.getByText("Подія")).toBeInTheDocument();
    expect(screen.getByText("Тип")).toBeInTheDocument();
    expect(screen.getByText("Важливість")).toBeInTheDocument();
  });

  it("identifies the timeline of every row across all lines", () => {
    renderList();

    expect(screen.getAllByRole("img", { name: "Основна лінія" }).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Основна лінія").length).toBeGreaterThan(0);
  });

  it("drops the timeline identity inside a single line", () => {
    renderList({ isAllLines: false });

    expect(screen.queryByRole("img", { name: "Основна лінія" })).not.toBeInTheDocument();
    expect(screen.queryByText("Основна лінія")).not.toBeInTheDocument();
  });

  it("renders every flattened event in one running list", () => {
    renderList({
      events: [
        makeTimelineEventView({ id: "a", title: "Перша" }),
        makeTimelineEventView({ id: "b", title: "Друга" }),
        makeTimelineEventView({ id: "c", title: "Третя" }),
      ],
    });

    expect(screen.getAllByText("Перша").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Друга").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Третя").length).toBeGreaterThan(0);
  });

  it("builds the context from chapter, page, story time and location", () => {
    renderList({
      events: [
        makeTimelineEventView({
          chapter: "Розділ 4",
          location: "Визима",
          pageNumber: 128,
          storyTime: "День третій",
        }),
      ],
    });

    expect(
      screen.getAllByText("Розділ 4 · стор. 128 · День третій · Визима").length,
    ).toBeGreaterThan(0);
  });

  it("opens the event when the row is activated", async () => {
    const onOpenEvent = vi.fn();
    renderList({
      events: [makeTimelineEventView({ id: "event-9", title: "Дуель на мосту" })],
      onOpenEvent,
    });

    await userEvent.click(screen.getByRole("button", { name: "Дуель на мосту" }));

    expect(onOpenEvent).toHaveBeenCalledWith("event-9");
  });

  it("guards a row with its reason, keeps the generic actions and leaks no timeline name", () => {
    renderList({
      events: [makeTimelineEventView({ id: "ahead", pageNumber: 90, title: "Таємне вбивство" })],
      guard: readingAt(20),
      renderActions: () => <button type="button">{messages.timeline.actions.maskedMenu}</button>,
    });

    expect(screen.getByText(GUARDED.future)).toBeInTheDocument();
    expect(screen.queryByText("Таємне вбивство")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: messages.timeline.actions.maskedMenu }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Основна лінія" })).not.toBeInTheDocument();
    expect(screen.queryByText("Основна лінія")).not.toBeInTheDocument();
  });

  it("keeps the context of a guarded row out of the page", () => {
    renderList({
      events: [
        makeTimelineEventView({
          chapter: "Розділ 9",
          id: "ahead",
          location: "Цинтра",
          pageNumber: 90,
          storyTime: "Ніч зради",
          summary: "Хтось помирає",
        }),
      ],
      guard: readingAt(20),
    });

    for (const hidden of ["Розділ 9", "Цинтра", "Ніч зради", "Хтось помирає", "стор. 90"]) {
      expect(document.body).not.toHaveTextContent(hidden);
    }
  });

  it("reveals a guarded row on demand", async () => {
    const { props } = renderList({
      events: [makeTimelineEventView({ id: "ahead", isSpoiler: true })],
      guard: readingAt(20),
    });

    expect(screen.getByText(messages.common.spoiler.hidden)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: GUARDED.reveal }));

    expect(props.revealHandlers.reveal).toHaveBeenCalledWith("ahead");
  });

  it("shows a revealed row in full", () => {
    const ahead = makeTimelineEventView({ id: "ahead", pageNumber: 90, title: "Таємне вбивство" });
    renderList({
      events: [ahead],
      guard: readingAt(20, grantsRevealing(ahead)),
      renderActions: () => <button type="button">Дії події</button>,
    });

    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Дії події" })).toBeInTheDocument();
  });

  it("hides a revealed row again through its own hide control", async () => {
    const ahead = makeTimelineEventView({ id: "ahead", pageNumber: 90 });
    const { props } = renderList({
      events: [ahead],
      guard: readingAt(20, grantsRevealing(ahead)),
    });

    await userEvent.click(screen.getByRole("button", { name: GUARDED.hide }));

    expect(props.revealHandlers.hide).toHaveBeenCalledWith("ahead");
  });
});
