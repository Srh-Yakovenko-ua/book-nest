import "@testing-library/jest-dom/vitest";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders, screen, userEvent } from "@/test-utils";

import { makeTimelineEventView } from "../model/timeline.fixtures";
import { EventCard } from "./event-card";

describe("EventCard", () => {
  it("shows the title, type and importance labels", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({ importance: "key", title: "Битва під Содденом" })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.getByText("Битва під Содденом")).toBeInTheDocument();
    expect(screen.getByText("Тип: Основна подія")).toBeInTheDocument();
    expect(screen.getByText("Важливість: Ключова")).toBeInTheDocument();
  });

  it("opens the event when the card is activated", async () => {
    const onOpen = vi.fn();
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({ id: "event-7", title: "Дуель на мосту" })}
        onOpen={onOpen}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Дуель на мосту" }));

    expect(onOpen).toHaveBeenCalledWith("event-7");
  });

  it("renders the whole context row and the footer page when nothing is suppressed", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({
          chapter: "Розділ 4",
          location: "Визима",
          pageNumber: 128,
          storyTime: "Третій день подорожі",
        })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.getByText("Розділ 4")).toBeInTheDocument();
    expect(screen.getByText("стор. 128")).toBeInTheDocument();
    expect(screen.getByText("Третій день подорожі")).toBeInTheDocument();
    expect(screen.getByText("Визима")).toBeInTheDocument();
  });

  it("keeps the page in the footer without a timeline pill", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({ pageNumber: 42 })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.getByText("стор. 42")).toBeInTheDocument();
  });

  it("renders no footer when there is neither a page nor a timeline pill", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({ pageNumber: null, timelineName: "Флешбеки" })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.queryByText(/стор\./)).not.toBeInTheDocument();
    expect(screen.queryByText("Флешбеки")).not.toBeInTheDocument();
  });

  it("drops the chapter that the chapter group already shows", () => {
    renderWithProviders(
      <EventCard
        contextMode="withoutChapter"
        event={makeTimelineEventView({ chapter: "Розділ 4", pageNumber: 128 })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.queryByText("Розділ 4")).not.toBeInTheDocument();
    expect(screen.getByText("стор. 128")).toBeInTheDocument();
  });

  it("drops the story time that the divider already shows", () => {
    renderWithProviders(
      <EventCard
        contextMode="withoutStoryTime"
        event={makeTimelineEventView({ chapter: "Розділ 4", storyTime: "Третій день подорожі" })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.queryByText("Третій день подорожі")).not.toBeInTheDocument();
    expect(screen.getByText("Розділ 4")).toBeInTheDocument();
  });

  it("marks an open thread with a badge", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({ threadStatus: "open" })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus="open"
      />,
    );

    expect(screen.getByText("Відкрите питання")).toBeInTheDocument();
  });

  it("marks a resolved thread with a badge", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({ threadStatus: "resolved" })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus="resolved"
      />,
    );

    expect(screen.getByText("Розв’язано")).toBeInTheDocument();
  });

  it("shows only the thread status it may disclose, not the raw saved one", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({ resolvedByEventId: "resolver", threadStatus: "resolved" })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.queryByText("Розв’язано")).not.toBeInTheDocument();
  });

  it("keeps the internal event details out of the card", () => {
    renderWithProviders(
      <EventCard
        contextMode="full"
        event={makeTimelineEventView({
          description: "Довгий опис події",
          personalNote: "Особиста нотатка",
        })}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.queryByText("Довгий опис події")).not.toBeInTheDocument();
    expect(screen.queryByText("Особиста нотатка")).not.toBeInTheDocument();
  });

  it("shows the timeline name only in the multi-line layout", () => {
    const event = makeTimelineEventView({ timelineName: "Флешбеки" });
    const { rerender } = renderWithProviders(
      <EventCard
        contextMode="full"
        event={event}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.queryByText("Флешбеки")).not.toBeInTheDocument();

    rerender(
      <EventCard
        contextMode="full"
        event={event}
        onOpen={vi.fn()}
        showTimelineName
        threadStatus={null}
      />,
    );

    expect(screen.getByText("Флешбеки")).toBeInTheDocument();
  });

  it("keeps the action control visible without hovering", () => {
    renderWithProviders(
      <EventCard
        actions={<button type="button">Дії події</button>}
        contextMode="full"
        event={makeTimelineEventView()}
        onOpen={vi.fn()}
        showTimelineName={false}
        threadStatus={null}
      />,
    );

    expect(screen.getByRole("button", { name: "Дії події" })).toBeInTheDocument();
  });
});
