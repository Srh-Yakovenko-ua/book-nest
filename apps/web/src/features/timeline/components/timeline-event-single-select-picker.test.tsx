import "@testing-library/jest-dom/vitest";

import type { ComponentProps } from "react";

import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import type { TimelineEditorGuard } from "../model/editor-target-guard";

import { makeEventsPage, makeTimelineEventView } from "../model/timeline.fixtures";
import { TimelineEventSingleSelectPicker } from "./timeline-event-single-select-picker";

type PickerProps = ComponentProps<typeof TimelineEventSingleSelectPicker>;

const DEBOUNCE_SETTLE_MS = 450;

const HIDDEN = messages.common.spoiler.hidden;

const REVEAL_LINKED = messages.timeline.form.revealLinked;

const FINISHED_GUARD: TimelineEditorGuard = {
  bookId: "book-1",
  progress: { currentPage: null, pagesCount: null, readingStatus: "finished" },
  reader: { currentPage: null, state: "finished" },
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function defaultEvents() {
  return [
    makeTimelineEventView({
      chapter: "Розділ 1",
      id: "event-a",
      pageNumber: 12,
      title: "Геральт прибуває",
    }),
    makeTimelineEventView({ id: "event-b", title: "Йеннефер зникає" }),
  ];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function listCalls() {
  return fetchMock.mock.calls
    .map(([url]) => new URL(String(url), "http://localhost"))
    .filter((url) => url.pathname === "/api/books/book-1/timeline-events");
}

function pickerProps(overrides: Partial<PickerProps> = {}): PickerProps {
  return {
    bookId: "book-1",
    excludeIds: [],
    guard: FINISHED_GUARD,
    labelledBy: "event-label",
    onRevealTarget: vi.fn(),
    onSelect: vi.fn(),
    revealedIds: new Set(),
    searchLabel: "Пошук події",
    value: null,
    ...overrides,
  };
}

function renderPicker(overrides: Partial<PickerProps> = {}) {
  const props = pickerProps(overrides);
  renderWithProviders(
    <>
      <span id="event-label">Подія</span>
      <TimelineEventSingleSelectPicker {...props} />
    </>,
  );
  return props;
}

function respondWithEvents(items = defaultEvents()) {
  fetchMock.mockImplementation((input) => {
    if (String(input).includes("/timeline-events")) {
      return Promise.resolve(jsonResponse(makeEventsPage(items)));
    }
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
}

function searchQueries() {
  return listCalls()
    .map((url) => url.searchParams.get("search"))
    .filter((search): search is string => search !== null);
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("TimelineEventSingleSelectPicker", () => {
  it("browses the book events before anything is typed", async () => {
    respondWithEvents();

    renderPicker();

    expect(await screen.findByRole("radio", { name: /Геральт прибуває/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Йеннефер зникає/ })).toBeInTheDocument();
    expect(searchQueries()).toEqual([]);
  });

  it("shows the timeline, chapter and page of a row", async () => {
    respondWithEvents();

    renderPicker();

    expect(await screen.findByText("Розділ 1")).toBeInTheDocument();
    expect(screen.getAllByText("Основна лінія").length).toBeGreaterThan(0);
    expect(screen.getByText("стор. 12")).toBeInTheDocument();
  });

  it("keeps browsing for a single character and searches the server from two", async () => {
    respondWithEvents();

    renderPicker();
    await screen.findByRole("radio", { name: /Геральт прибуває/ });
    const input = screen.getByLabelText("Пошук події");

    await userEvent.type(input, "Й");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, DEBOUNCE_SETTLE_MS));
    });
    expect(searchQueries()).toEqual([]);

    await userEvent.type(input, "е");

    await waitFor(() => expect(searchQueries()).toEqual(["Йе"]), { timeout: 3000 });
  });

  it("hides the excluded events", async () => {
    respondWithEvents();

    renderPicker({ excludeIds: ["event-b"] });

    expect(await screen.findByRole("radio", { name: /Геральт прибуває/ })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Йеннефер зникає/ })).not.toBeInTheDocument();
  });

  it("reports the chosen event", async () => {
    respondWithEvents();
    const { onSelect } = renderPicker();

    await userEvent.click(await screen.findByRole("radio", { name: /Йеннефер зникає/ }));

    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "event-b" }));
  });

  it("moves through the events with the arrows and reports only the activated one", async () => {
    respondWithEvents();
    const { onSelect } = renderPicker();
    (await screen.findByRole("radio", { name: /Геральт прибуває/ })).focus();

    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: /Йеннефер зникає/ })).toHaveFocus();
    expect(onSelect).not.toHaveBeenCalled();

    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "event-b" }));
  });

  it("tells the reader when the book has no events to offer", async () => {
    respondWithEvents([]);

    renderPicker();

    expect(
      await screen.findByText(messages.timeline.picker.empty, {
        selector: "p:not([role=status])",
      }),
    ).toBeInTheDocument();
  });

  it("recovers from a failed load through retry", async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    respondWithEvents();

    renderPicker();

    await userEvent.click(await screen.findByRole("button", { name: "Повторити" }));

    expect(await screen.findByRole("radio", { name: /Геральт прибуває/ })).toBeInTheDocument();
  });

  it("keeps the loaded events instead of an error when a background refresh fails", async () => {
    respondWithEvents();
    const { queryClient } = renderWithProviders(
      <TimelineEventSingleSelectPicker {...pickerProps()} />,
    );
    expect(await screen.findByRole("radio", { name: /Геральт прибуває/ })).toBeInTheDocument();

    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    await act(() => queryClient.refetchQueries());

    expect(screen.getByRole("radio", { name: /Геральт прибуває/ })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("TimelineEventSingleSelectPicker protected targets", () => {
  function markedEvents() {
    return [
      makeTimelineEventView({
        chapter: "Розділ 9",
        id: "event-marked",
        isSpoiler: true,
        pageNumber: 90,
        title: "Смерть наставника",
      }),
      makeTimelineEventView({ id: "event-b", title: "Йеннефер зникає" }),
    ];
  }

  it("offers a protected target only as a generic hidden option", async () => {
    respondWithEvents(markedEvents());

    renderPicker();

    expect(await screen.findByRole("radio", { name: HIDDEN })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: REVEAL_LINKED })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Йеннефер зникає/ })).toBeInTheDocument();
    for (const hidden of ["Смерть наставника", "Розділ 9", "стор. 90"]) {
      expect(document.body).not.toHaveTextContent(hidden);
    }
  });

  it("asks to reveal exactly the protected target the reader chose", async () => {
    respondWithEvents(markedEvents());
    const { onRevealTarget } = renderPicker();

    await userEvent.click(await screen.findByRole("button", { name: REVEAL_LINKED }));

    expect(onRevealTarget).toHaveBeenCalledWith("event-marked");
  });

  it("names a protected target once the reader has revealed it", async () => {
    respondWithEvents(markedEvents());

    renderPicker({ revealedIds: new Set(["event-marked"]) });

    expect(await screen.findByRole("radio", { name: /Смерть наставника/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: REVEAL_LINKED })).not.toBeInTheDocument();
  });

  it("hides a target beyond the reading position from a reader mid-book", async () => {
    respondWithEvents([makeTimelineEventView({ id: "event-ahead", pageNumber: 300 })]);

    renderPicker({
      guard: {
        bookId: "book-1",
        progress: { currentPage: 100, pagesCount: 400, readingStatus: "reading" },
        reader: { currentPage: 100, state: "comparable" },
      },
    });

    expect(await screen.findByRole("radio", { name: HIDDEN })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Геральт прибуває до Визими");
  });
});
