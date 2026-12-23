import "@testing-library/jest-dom/vitest";

import type { BookView, TimelineEventView } from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { bookKeys } from "../../books/api/book-keys";
import { makeBookDetailsView, makeBookView } from "../../books/components/book-details.fixtures";
import { timelineKeys } from "../api/timeline-keys";
import {
  makeEventsPage,
  makeReadingPosition,
  makeTimelineEventView,
  makeTimelineListView,
  makeTimelineOverview,
  makeTimelineSummary,
  makeTimelineView,
} from "../model/timeline.fixtures";
import { BookTimelineBlock } from "./book-timeline-block";

const LINE_PICKER_LABEL = "Лінії";

const FILTERS = messages.common.filters;

const TIMELINE_FILTERS = messages.timeline.filters;

const TIMELINE_STATES = messages.timeline.states;

const COLLECTION = messages.common.collection;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let timelinesResponder: () => Response;
let summaryResponder: () => Response;
let overviewResponder: () => Promise<Response> | Response;
let eventsResponder: (params: URLSearchParams) => Promise<Response> | Response;
let mutationResponder: (url: string, method: string) => Response;

function eventsCalls() {
  return fetchMock.mock.calls.filter(
    ([url, init]) =>
      String(url).includes("/timeline-events") && (init?.method ?? "GET").toUpperCase() === "GET",
  );
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lastEventsParams(): URLSearchParams {
  const last = eventsCalls().at(-1);
  if (last === undefined) throw new Error("no events request captured");
  return new URL(String(last[0]), "http://localhost").searchParams;
}

function linePicker(): HTMLElement {
  return screen.getByRole("combobox", { name: LINE_PICKER_LABEL });
}

async function openLinePicker() {
  await userEvent.click(linePicker());
  await screen.findByRole("option", { name: /Усі лінії/ });
}

function renderBlock(
  search = "",
  onUrlUpdate?: OnUrlUpdateFunction,
  book: BookView = makeBookView({ id: "book-1", pagesCount: 320 }),
) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={search}>
      <BookTimelineBlock book={book} />
    </NuqsTestingAdapter>,
  );
}

function trackUrl() {
  const events: UrlUpdateEvent[] = [];
  const onUrlUpdate: OnUrlUpdateFunction = (event) => {
    events.push(event);
  };
  return { events, onUrlUpdate };
}

beforeEach(() => {
  window.localStorage.clear();
  timelinesResponder = () => jsonResponse(makeTimelineListView());
  summaryResponder = () => jsonResponse(makeTimelineSummary());
  overviewResponder = () => jsonResponse(makeTimelineOverview());
  eventsResponder = () => jsonResponse(makeEventsPage([makeTimelineEventView()]));
  mutationResponder = () => jsonResponse(makeTimelineView());

  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = String(input);
    const method = (init?.method ?? "GET").toUpperCase();
    if (method !== "GET") return Promise.resolve(mutationResponder(url, method));
    if (url.includes("/timeline/summary")) return Promise.resolve(summaryResponder());
    if (url.includes("/timeline/overview")) return Promise.resolve(overviewResponder());
    if (url.includes("/timeline-events")) {
      return Promise.resolve(eventsResponder(new URL(url, "http://localhost").searchParams));
    }
    if (url.includes("/timelines")) return Promise.resolve(timelinesResponder());
    return Promise.reject(new Error(`unexpected fetch: ${url}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("BookTimelineBlock", () => {
  it("renders the timeline heading with the total event count", async () => {
    summaryResponder = () => jsonResponse(makeTimelineSummary({ totalEvents: 5 }));

    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Хронологія подій"),
    );
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("5");
  });

  it("shows all lines as the current selection next to a single line", async () => {
    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    expect(linePicker()).toHaveTextContent("Усі лінії");
    expect(screen.getAllByText("Основна лінія").length).toBeGreaterThan(0);
  });

  it("lists every line with its event count in the line picker", async () => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ eventsCount: 5, id: "line-1", name: "Лінія А" }),
            makeTimelineView({ eventsCount: 3, id: "line-2", isDefault: false, name: "Лінія Б" }),
          ],
        }),
      );
    summaryResponder = () => jsonResponse(makeTimelineSummary({ totalEvents: 8 }));

    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    expect(linePicker()).toHaveTextContent("Усі лінії8");

    await openLinePicker();

    expect(screen.getByRole("option", { name: "Усі лінії 8" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Лінія А 5" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Лінія Б 3" })).toBeInTheDocument();
  });

  it("requests events without a timeline id while in all-lines mode", async () => {
    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    expect(lastEventsParams().has("timelineId")).toBe(false);
  });

  it("filters events to a line when it is picked from the line select", async () => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ id: "line-1", name: "Лінія А" }),
            makeTimelineView({ id: "line-2", isDefault: false, name: "Лінія Б" }),
          ],
        }),
      );
    const { events, onUrlUpdate } = trackUrl();

    renderBlock("", onUrlUpdate);

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await openLinePicker();
    await userEvent.click(screen.getByRole("option", { name: "Лінія Б 3" }));

    await waitFor(() => expect(events.at(-1)?.searchParams.get("timelineId")).toBe("line-2"));
    expect(linePicker()).toHaveTextContent("Лінія Б3");
  });

  it("switches to the internal line order when a line is picked from all lines", async () => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ id: "line-1", name: "Лінія А" }),
            makeTimelineView({ id: "line-2", isDefault: false, name: "Лінія Б" }),
          ],
        }),
      );

    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    expect(lastEventsParams().get("sort")).toBe("book_order");

    await openLinePicker();
    await userEvent.click(screen.getByRole("option", { name: "Лінія Б 3" }));

    await waitFor(() => expect(lastEventsParams().get("sort")).toBe("timeline_order"));
  });

  it("opens a deep link to a line in that line's own order", async () => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ id: "line-1", name: "Лінія А" }),
            makeTimelineView({ id: "line-2", isDefault: false, name: "Лінія Б" }),
          ],
        }),
      );

    renderBlock("?timelineId=line-2");

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });

    await waitFor(() => expect(lastEventsParams().get("timelineId")).toBe("line-2"));
    expect(lastEventsParams().get("sort")).toBe("timeline_order");
  });

  it("recovers to the all-lines order when the linked line no longer exists", async () => {
    const { events, onUrlUpdate } = trackUrl();

    renderBlock("?timelineId=gone", onUrlUpdate);

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });

    await waitFor(() => expect(events.at(-1)?.searchParams.get("timelineId")).toBeNull());
    expect(lastEventsParams().get("sort")).toBe("book_order");
    expect(lastEventsParams().has("timelineId")).toBe(false);
  });

  it("switches from the stream to the list view", async () => {
    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await userEvent.click(screen.getByRole("radio", { name: "Таблиця" }));

    expect(screen.getByRole("radio", { name: "Таблиця" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Стрічка" })).not.toBeChecked();
  });

  it("hides the line navigation and the view switch in the overview", async () => {
    renderBlock("?view=overview");

    expect(await screen.findByRole("heading", { name: "Огляд хронології" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "До подій" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: LINE_PICKER_LABEL })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Таблиця" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Керувати лініями" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Огляд хронології" })).not.toBeInTheDocument();
  });

  it("opens the overview from its own action and returns to the last events view", async () => {
    const { events, onUrlUpdate } = trackUrl();

    renderBlock("", onUrlUpdate);

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await userEvent.click(screen.getByRole("radio", { name: "Таблиця" }));
    await userEvent.click(screen.getByRole("button", { name: "Огляд хронології" }));

    expect(await screen.findByRole("heading", { name: "Огляд хронології" })).toBeInTheDocument();
    await waitFor(() => expect(events.at(-1)?.searchParams.get("view")).toBe("overview"));

    await userEvent.click(screen.getByRole("button", { name: "До подій" }));

    await waitFor(() => expect(events.at(-1)?.searchParams.get("view")).toBe("list"));
    expect(screen.getByRole("radio", { name: "Таблиця" })).toBeChecked();
  });

  it("shows a skeleton while the timeline is loading", () => {
    fetchMock.mockImplementation(() => new Promise<Response>(() => {}));

    renderBlock();

    expect(screen.getByRole("status", { name: TIMELINE_STATES.loading })).toBeInTheDocument();
  });

  it("shows an error with a retry that recovers", async () => {
    let call = 0;
    timelinesResponder = () =>
      call++ === 0 ? jsonResponse({ message: "boom" }, 500) : jsonResponse(makeTimelineListView());

    renderBlock();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Не вдалося завантажити хронологію. Перевір з’єднання та спробуй ще раз.",
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Повторити" }));

    expect(
      await screen.findByRole("button", { name: "Геральт прибуває до Визими" }),
    ).toBeInTheDocument();
  });

  it("keeps the loaded events and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderBlock();
    expect(
      await screen.findByRole("button", { name: "Геральт прибуває до Визими" }),
    ).toBeInTheDocument();

    eventsResponder = () => jsonResponse({ message: "boom" }, 500);
    await act(() => queryClient.invalidateQueries({ queryKey: timelineKeys.events("book-1") }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Геральт прибуває до Визими" })).toBeInTheDocument();
    expect(screen.queryByText(messages.timeline.states.errorText)).not.toBeInTheDocument();
  });

  it("keeps the overview and shows the refresh banner when an overview refetch fails", async () => {
    const { queryClient } = renderBlock("?view=overview");
    expect(await screen.findByText(messages.timeline.overview.byType)).toBeInTheDocument();

    overviewResponder = () => jsonResponse({ message: "boom" }, 500);
    await act(() => queryClient.refetchQueries({ queryKey: timelineKeys.overview("book-1") }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getByText(messages.timeline.overview.byType)).toBeInTheDocument();
  });

  it("leaves the refresh banner to the book page while the book refetch has failed", async () => {
    const { queryClient } = renderBlock("?view=overview");
    expect(await screen.findByText(messages.timeline.overview.byType)).toBeInTheDocument();
    overviewResponder = () => jsonResponse({ message: "boom" }, 500);
    await act(() => queryClient.refetchQueries({ queryKey: timelineKeys.overview("book-1") }));
    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();

    await act(async () => {
      queryClient.setQueryData(bookKeys.detail("book-1"), makeBookDetailsView({ id: "book-1" }));
      await queryClient
        .fetchQuery({
          queryFn: () => Promise.reject(new Error("book refetch failed")),
          queryKey: bookKeys.detail("book-1"),
        })
        .catch(() => undefined);
    });

    await waitFor(() =>
      expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument(),
    );
    expect(screen.getByText(messages.timeline.overview.byType)).toBeInTheDocument();
  });

  it("watches the book refetch state without requesting the book itself", async () => {
    renderBlock("?view=overview");

    expect(await screen.findByText(messages.timeline.overview.byType)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.map(([input]) => new URL(String(input), "http://localhost").pathname),
    ).not.toContain("/api/books/book-1");
  });

  it("shows the empty state when a book has no events", async () => {
    summaryResponder = () => jsonResponse(makeTimelineSummary({ timelines: [], totalEvents: 0 }));
    eventsResponder = () => jsonResponse(makeEventsPage([]));

    renderBlock();

    expect(await screen.findByText("Тут поки немає подій")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Додати першу подію" })).toBeInTheDocument();
  });

  it("shows the line-empty state for a selected empty line", async () => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ id: "line-1", name: "Лінія А" }),
            makeTimelineView({ id: "line-2", isDefault: false, name: "Лінія Б" }),
          ],
        }),
      );
    eventsResponder = () => jsonResponse(makeEventsPage([]));

    renderBlock("?timelineId=line-2");

    expect(await screen.findByText("У цій часовій лінії ще немає подій")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Обрати іншу лінію" })).toBeInTheDocument();
  });

  it("shows the search-empty state and clears it on demand", async () => {
    eventsResponder = (params) =>
      jsonResponse(makeEventsPage(params.get("search") === null ? [makeTimelineEventView()] : []));

    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await userEvent.type(screen.getByLabelText("Пошук подій"), "zzz");

    expect(await screen.findByText(TIMELINE_STATES.searchEmptyText)).toBeInTheDocument();
    const clearActions = screen.getAllByRole("button", { name: TIMELINE_STATES.searchEmptyAction });
    const emptyStateClear = clearActions.at(-1);
    if (emptyStateClear === undefined) throw new Error("no clear action in the search-empty state");
    expect(clearActions).toHaveLength(2);

    await userEvent.click(emptyStateClear);

    expect(
      await screen.findByRole("button", { name: "Геральт прибуває до Визими" }),
    ).toBeInTheDocument();
  });

  it("names the clear button of the search field after the search, not after the filters", async () => {
    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    const search = screen.getByRole("textbox", { name: TIMELINE_FILTERS.searchLabel });
    await userEvent.type(search, "Геральт");
    await waitFor(() => expect(lastEventsParams().get("search")).toBe("Геральт"));
    expect(
      screen.queryByRole("button", { name: TIMELINE_STATES.filteredEmptyAction }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: COLLECTION.search.clear }));

    expect(search).toHaveValue("");
    expect(search).toHaveFocus();
    await waitFor(() => expect(lastEventsParams().has("search")).toBe(false));
  });

  it("marks the current reading position on the stream", async () => {
    overviewResponder = () =>
      jsonResponse(
        makeTimelineOverview({
          readingPosition: makeReadingPosition({
            currentPage: 25,
            positionKnown: true,
            state: "comparable",
          }),
        }),
      );
    eventsResponder = () =>
      jsonResponse(
        makeEventsPage([
          makeTimelineEventView({ id: "e1", pageNumber: 10, title: "Пролог" }),
          makeTimelineEventView({ id: "e2", pageNumber: 20, title: "Зав’язка" }),
          makeTimelineEventView({ id: "e3", pageNumber: 30, title: "Кульмінація" }),
        ]),
      );

    renderBlock();

    expect(await screen.findByText("Ви тут · стор. 25")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "До моєї позиції" })).toBeInTheDocument();
  });

  it("hides events beyond the reading position and reveals them on demand", async () => {
    overviewResponder = () =>
      jsonResponse(
        makeTimelineOverview({
          readingPosition: makeReadingPosition({
            currentPage: 25,
            guardDefault: true,
            positionKnown: true,
            state: "comparable",
          }),
        }),
      );
    eventsResponder = () =>
      jsonResponse(
        makeEventsPage([
          makeTimelineEventView({ id: "read", pageNumber: 10, title: "Уже прочитане" }),
          makeTimelineEventView({ id: "ahead", pageNumber: 30, title: "Таємне вбивство" }),
        ]),
      );

    renderBlock();

    expect(await screen.findByText("Ви ще не дійшли до цієї події")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Таємне вбивство" })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Показати подію" }));

    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
  });

  it("keeps a revealed event visible while the filters change", async () => {
    overviewResponder = () =>
      jsonResponse(
        makeTimelineOverview({
          readingPosition: makeReadingPosition({
            currentPage: 25,
            guardDefault: true,
            positionKnown: true,
            state: "comparable",
          }),
        }),
      );
    eventsResponder = () =>
      jsonResponse(
        makeEventsPage([
          makeTimelineEventView({ id: "read", pageNumber: 10, title: "Уже прочитане" }),
          makeTimelineEventView({ id: "ahead", pageNumber: 30, title: "Таємне вбивство" }),
        ]),
      );

    renderBlock();

    await screen.findByText("Ви ще не дійшли до цієї події");
    await userEvent.click(screen.getByRole("button", { name: "Показати подію" }));
    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Пошук подій"), "вбивство");

    await waitFor(() => expect(lastEventsParams().get("search")).toBe("вбивство"));
    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
  });

  it("shows overview distributions and filters by a chosen type", async () => {
    overviewResponder = () =>
      jsonResponse(
        makeTimelineOverview({
          byType: [
            { count: 5, eventType: "main" },
            { count: 2, eventType: "death" },
          ],
          totalEvents: 7,
        }),
      );

    const { events, onUrlUpdate } = trackUrl();

    renderBlock("?view=overview", onUrlUpdate);

    expect(await screen.findByText("За типом подій")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Смерть персонажа/ }));

    await waitFor(() => expect(lastEventsParams().get("eventType")).toBe("death"));
    await waitFor(() => expect(events.at(-1)?.searchParams.get("view")).toBe("stream"));
  });

  it("drills down from the overview importance row to a single importance", async () => {
    overviewResponder = () =>
      jsonResponse(
        makeTimelineOverview({
          byImportance: [{ count: 2, importance: "key" }],
          totalEvents: 2,
        }),
      );

    renderBlock("?view=overview");

    await screen.findByText("За важливістю");
    await userEvent.click(screen.getByRole("button", { name: /Ключова/ }));

    await waitFor(() => expect(lastEventsParams().get("importance")).toBe("key"));
    expect(lastEventsParams().get("sort")).toBe("book_order");
    expect(lastEventsParams().has("timelineId")).toBe(false);
  });

  it("drills down from the overview timeline row into that line", async () => {
    renderBlock("?view=overview");

    await screen.findByText("Щільність подій за розділами");
    await userEvent.click(screen.getByRole("button", { name: /Основна лінія/ }));

    await waitFor(() => expect(lastEventsParams().get("timelineId")).toBe("line-1"));
    expect(lastEventsParams().get("sort")).toBe("timeline_order");
  });

  it("drills down from the chapterless footer", async () => {
    renderBlock("?view=overview");

    await userEvent.click(await screen.findByRole("button", { name: /Без зазначеного розділу/ }));

    await waitFor(() => expect(lastEventsParams().get("withoutChapter")).toBe("true"));
    expect(lastEventsParams().get("sort")).toBe("book_order");
    expect(lastEventsParams().has("eventType")).toBe(false);
  });

  it("sends the without-chapter facet from the filter sheet", async () => {
    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await userEvent.click(screen.getByRole("button", { name: /Фільтри/ }));

    const sheet = await screen.findByRole("dialog");
    await userEvent.click(within(sheet).getByRole("switch", { name: "Без зазначеного розділу" }));

    await waitFor(() => expect(lastEventsParams().get("withoutChapter")).toBe("true"));
  });

  it("clears the active facets with the global reset", async () => {
    renderBlock();

    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await userEvent.click(screen.getByRole("button", { name: /Фільтри/ }));

    const sheet = await screen.findByRole("dialog");
    await userEvent.click(within(sheet).getByRole("switch", { name: "Без зазначеного розділу" }));
    await userEvent.keyboard("{Escape}");

    await waitFor(() => expect(lastEventsParams().get("withoutChapter")).toBe("true"));
    expect(
      await screen.findByRole("button", {
        name: FILTERS.removeFilter.replace("{label}", TIMELINE_FILTERS.withoutChapter),
      }),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: FILTERS.clearAll }));

    await waitFor(() => expect(lastEventsParams().has("withoutChapter")).toBe(false));
  });
});

describe("BookTimelineBlock live filter sheet", () => {
  async function openLiveFilters() {
    await screen.findByRole("button", { name: "Геральт прибуває до Визими" });
    await userEvent.click(screen.getByRole("button", { name: FILTERS.trigger }));
    return screen.findByRole("dialog", { name: FILTERS.title });
  }

  it("says in its header that changes apply at once", async () => {
    renderBlock();

    const sheet = await openLiveFilters();

    expect(sheet).toHaveAccessibleDescription(expect.stringContaining(FILTERS.liveDescription));
    expect(within(sheet).queryByRole("button", { name: FILTERS.apply })).not.toBeInTheDocument();
  });

  it("applies an edit at once and keeps the sheet open", async () => {
    renderBlock();
    const sheet = await openLiveFilters();

    await userEvent.click(
      within(sheet).getByRole("switch", { name: TIMELINE_FILTERS.withoutChapter }),
    );

    await waitFor(() => expect(lastEventsParams().get("withoutChapter")).toBe("true"));
    expect(screen.getByRole("dialog", { name: FILTERS.title })).toBeInTheDocument();
  });

  it("keeps Reset disabled while the filters are at their defaults", async () => {
    renderBlock();

    const sheet = await openLiveFilters();

    expect(within(sheet).getByRole("button", { name: FILTERS.reset })).toBeDisabled();
  });

  it("commits the defaults on Reset and keeps the sheet open", async () => {
    renderBlock();
    const sheet = within(await openLiveFilters());
    await userEvent.click(sheet.getByRole("switch", { name: TIMELINE_FILTERS.withoutChapter }));
    await userEvent.click(sheet.getByRole("switch", { name: TIMELINE_FILTERS.unresolved }));
    await waitFor(() => expect(lastEventsParams().get("unresolved")).toBe("true"));

    await userEvent.click(sheet.getByRole("button", { name: FILTERS.reset }));

    await waitFor(() => expect(lastEventsParams().has("unresolved")).toBe(false));
    expect(lastEventsParams().has("withoutChapter")).toBe(false);
    expect(screen.getByRole("dialog", { name: FILTERS.title })).toBeInTheDocument();
    expect(sheet.getByRole("switch", { name: TIMELINE_FILTERS.withoutChapter })).not.toBeChecked();
    expect(sheet.getByRole("button", { name: FILTERS.reset })).toBeDisabled();
  });

  it("only closes the sheet on Done, keeping the applied filters", async () => {
    renderBlock();
    const sheet = within(await openLiveFilters());
    await userEvent.click(sheet.getByRole("switch", { name: TIMELINE_FILTERS.withoutChapter }));
    await waitFor(() => expect(lastEventsParams().get("withoutChapter")).toBe("true"));
    const requestsBeforeDone = eventsCalls().length;

    await userEvent.click(sheet.getByRole("button", { name: FILTERS.done }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: FILTERS.title })).not.toBeInTheDocument(),
    );
    expect(eventsCalls()).toHaveLength(requestsBeforeDone);
    expect(lastEventsParams().get("withoutChapter")).toBe("true");
    expect(
      screen.getByRole("button", {
        name: FILTERS.removeFilter.replace("{label}", TIMELINE_FILTERS.withoutChapter),
      }),
    ).toBeInTheDocument();
  });
});

describe("BookTimelineBlock timeline management", () => {
  beforeEach(() => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ id: "line-1", name: "Лінія А", position: 0 }),
            makeTimelineView({
              id: "line-2",
              isDefault: false,
              name: "Лінія Б",
              position: 1,
            }),
          ],
        }),
      );
  });

  async function openManage() {
    await userEvent.click(await screen.findByRole("button", { name: "Керувати лініями" }));
    return screen.findByRole("dialog", { name: "Керування лініями" });
  }

  async function openRowMenu(name: string) {
    await userEvent.click(await screen.findByRole("button", { name: `Дії лінії «${name}»` }));
    return screen.findByRole("menu");
  }

  it("keeps exactly one management dialog mounted at a time", async () => {
    renderBlock();

    await openManage();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: "Нова часова лінія" }));

    expect(await screen.findByRole("dialog", { name: "Нова часова лінія" })).toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryByRole("dialog", { name: "Керування лініями" })).not.toBeInTheDocument();
  });

  it("returns to Manage when the create form is cancelled", async () => {
    renderBlock();

    await openManage();
    await userEvent.click(screen.getByRole("button", { name: "Нова часова лінія" }));
    await screen.findByRole("dialog", { name: "Нова часова лінія" });
    await userEvent.click(screen.getByRole("button", { name: "Скасувати" }));

    expect(await screen.findByRole("dialog", { name: "Керування лініями" })).toBeInTheDocument();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("returns to Manage after a successful create", async () => {
    renderBlock();

    await openManage();
    await userEvent.click(screen.getByRole("button", { name: "Нова часова лінія" }));
    await screen.findByRole("dialog", { name: "Нова часова лінія" });
    await userEvent.type(screen.getByLabelText(/Назва лінії/), "Спогади");
    await userEvent.click(screen.getByRole("button", { name: "Створити лінію" }));

    expect(await screen.findByRole("dialog", { name: "Керування лініями" })).toBeInTheDocument();
  });

  it("returns to Manage after editing a line", async () => {
    renderBlock();

    await openManage();
    await userEvent.click(
      within(await openRowMenu("Лінія Б")).getByRole("menuitem", { name: "Редагувати" }),
    );

    expect(await screen.findByRole("dialog", { name: "Редагувати лінію" })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/Назва лінії/), " нова");
    await userEvent.click(screen.getByRole("button", { name: "Зберегти зміни" }));

    expect(await screen.findByRole("dialog", { name: "Керування лініями" })).toBeInTheDocument();
  });

  it("closes the whole management flow from the dialog dismiss control", async () => {
    renderBlock();

    const manageDialog = await openManage();
    await userEvent.click(within(manageDialog).getByRole("button", { name: "Закрити" }));

    await waitFor(() => expect(screen.queryAllByRole("dialog")).toHaveLength(0));
  });

  it("falls back to all lines when the selected line is deleted, not to the move target", async () => {
    const { events, onUrlUpdate } = trackUrl();
    mutationResponder = (_url, method) =>
      method === "DELETE"
        ? jsonResponse({
            deletedAt: "2026-07-23T10:00:00.000Z",
            purgeAt: "2026-07-30T10:00:00.000Z",
            timelineId: "line-2",
          })
        : jsonResponse(makeTimelineView());

    renderBlock("?timelineId=line-2", onUrlUpdate);

    await openManage();
    await userEvent.click(
      within(await openRowMenu("Лінія Б")).getByRole("menuitem", { name: "Видалити лінію" }),
    );

    expect(
      await screen.findByRole("alertdialog", { name: "Видалити лінію хронології?" }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "Перенести події до іншої лінії" }));

    await userEvent.click(screen.getByRole("button", { name: "Перенести й видалити" }));

    await waitFor(() => expect(events.at(-1)?.searchParams.get("timelineId")).toBeNull());
    expect(await screen.findByRole("dialog", { name: "Керування лініями" })).toBeInTheDocument();
  });
});

describe("BookTimelineBlock event reorder errors", () => {
  const FIRST_EVENTS = [
    makeTimelineEventView({ id: "e1", title: "Пролог" }),
    makeTimelineEventView({ id: "e2", title: "Зав’язка" }),
  ];

  beforeEach(() => {
    vi.spyOn(toast, "error");
    eventsResponder = () => jsonResponse(makeEventsPage(FIRST_EVENTS));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function moveFirstEventDown() {
    await screen.findByRole("button", { name: "Пролог" });
    await userEvent.click(screen.getByRole("button", { name: "Дії події «Пролог»" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Перемістити нижче" }));
  }

  it("warns about the conflict and reloads the events on a reorder conflict", async () => {
    mutationResponder = () =>
      jsonResponse({ code: "timeline_reorder_conflict", message: "conflict" }, 409);
    eventsResponder = () => {
      const reorderSent = fetchMock.mock.calls.some(([url]) => String(url).includes("/reorder"));
      return jsonResponse(
        makeEventsPage(
          reorderSent
            ? [...FIRST_EVENTS, makeTimelineEventView({ id: "e3", title: "Кульмінація" })]
            : FIRST_EVENTS,
        ),
      );
    };

    renderBlock();
    await moveFirstEventDown();

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Порядок уже змінився. Онови сторінку та спробуй ще раз.",
      ),
    );
    expect(await screen.findByRole("button", { name: "Кульмінація" })).toBeInTheDocument();
  });

  it("reorder handler ignores a stale placeholder list", async () => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ id: "line-1", name: "Лінія А" }),
            makeTimelineView({ id: "line-2", isDefault: false, name: "Лінія Б" }),
          ],
        }),
      );
    eventsResponder = (params) =>
      params.has("timelineId")
        ? new Promise<Response>(() => {})
        : jsonResponse(makeEventsPage(FIRST_EVENTS));

    renderBlock();
    await screen.findByRole("button", { name: "Пролог" });
    await openLinePicker();
    await userEvent.click(screen.getByRole("option", { name: "Лінія Б 3" }));
    await waitFor(() => expect(lastEventsParams().get("timelineId")).toBe("line-2"));

    const staleList = screen.getByRole("button", { name: "Пролог" }).closest("[aria-busy]");
    expect(staleList).toHaveAttribute("aria-busy", "true");
    expect(staleList).toHaveAttribute("inert");

    await moveFirstEventDown();

    expect(screen.getByRole("menuitem", { name: "Перемістити нижче" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/reorder"))).toBe(false);
  });

  it("toasts the generic reorder error instead of a conflict on a 409 without the conflict code", async () => {
    mutationResponder = () => jsonResponse({ message: "conflict" }, 409);

    renderBlock();
    await moveFirstEventDown();

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Не вдалося змінити порядок"));
    expect(toast.error).not.toHaveBeenCalledWith(
      "Порядок уже змінився. Онови сторінку та спробуй ще раз.",
    );
  });
});

describe("BookTimelineBlock event menu", () => {
  const ACTIONS = messages.timeline.actions;
  const EVENTS = [
    makeTimelineEventView({ id: "e1", title: "Пролог" }),
    makeTimelineEventView({ id: "e2", title: "Зав’язка" }),
    makeTimelineEventView({ id: "e3", title: "Кульмінація" }),
  ];

  function menuItem(label: string): HTMLElement {
    return screen.getByRole("menuitem", { name: new RegExp(`^${label}`) });
  }

  async function openEventMenu(title: string) {
    await screen.findByRole("button", { name: title });
    await userEvent.click(screen.getByRole("button", { name: `Дії події «${title}»` }));
    await screen.findByRole("menuitem", { name: ACTIONS.delete });
  }

  beforeEach(() => {
    eventsResponder = () => jsonResponse(makeEventsPage(EVENTS));
  });

  it("orders edit, the reorder moves, the timeline move and delete", async () => {
    timelinesResponder = () =>
      jsonResponse(
        makeTimelineListView({
          timelines: [
            makeTimelineView({ id: "line-1", name: "Лінія А" }),
            makeTimelineView({ id: "line-2", isDefault: false, name: "Лінія Б" }),
          ],
        }),
      );

    renderBlock();
    await openEventMenu("Зав’язка");

    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([
      ACTIONS.edit,
      ACTIONS.moveUp,
      ACTIONS.moveDown,
      ACTIONS.moveToTop,
      ACTIONS.moveToBottom,
      ACTIONS.moveToLine,
      ACTIONS.delete,
    ]);
  });

  it("keeps the first event from moving up and says it is already first", async () => {
    renderBlock();
    await openEventMenu("Пролог");

    for (const label of [ACTIONS.moveUp, ACTIONS.moveToTop]) {
      expect(menuItem(label)).toHaveAttribute("aria-disabled", "true");
      expect(menuItem(label)).toHaveTextContent(ACTIONS.firstItem);
    }
    expect(menuItem(ACTIONS.moveDown)).not.toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the last event from moving down and says it is already last", async () => {
    renderBlock();
    await openEventMenu("Кульмінація");

    for (const label of [ACTIONS.moveDown, ACTIONS.moveToBottom]) {
      expect(menuItem(label)).toHaveAttribute("aria-disabled", "true");
      expect(menuItem(label)).toHaveTextContent(ACTIONS.lastItem);
    }
    expect(menuItem(ACTIONS.moveUp)).not.toHaveAttribute("aria-disabled", "true");
  });

  it("asks to load the remaining events before moving one to the end", async () => {
    eventsResponder = () => jsonResponse(makeEventsPage(EVENTS, { pagesCount: 2, totalCount: 6 }));

    renderBlock();
    await openEventMenu("Пролог");

    expect(menuItem(ACTIONS.moveToBottom)).toHaveAttribute("aria-disabled", "true");
    expect(menuItem(ACTIONS.moveToBottom)).toHaveTextContent(ACTIONS.loadRemaining);
    expect(menuItem(ACTIONS.moveDown)).not.toHaveAttribute("aria-disabled", "true");
  });

  it("offers no move to another timeline while the book has a single timeline", async () => {
    renderBlock();
    await openEventMenu("Пролог");

    expect(screen.queryByRole("menuitem", { name: ACTIONS.moveToLine })).not.toBeInTheDocument();
  });
});

describe("BookTimelineBlock spoiler protection", () => {
  const ACTIONS = messages.timeline.actions;
  const BULK = messages.timeline.bulkReveal;
  const CANCEL = messages.common.confirmation.cancel;
  const DELETE = messages.timeline.deleteDialog;
  const EDIT_BOUNDARY = messages.common.spoiler.editBoundary;
  const GUARDED = messages.timeline.guarded;
  const READING_AT_25 = makeTimelineOverview({
    readingPosition: makeReadingPosition({
      currentPage: 25,
      positionKnown: true,
      state: "comparable",
    }),
  });
  const TWO_LINES = makeTimelineListView({
    timelines: [
      makeTimelineView({ id: "line-1", name: "Лінія А" }),
      makeTimelineView({ id: "line-2", isDefault: false, name: "Лінія Б" }),
    ],
  });

  async function confirmBulkReveal() {
    await userEvent.click(screen.getByRole("button", { name: BULK.action }));
    const dialog = await screen.findByRole("alertdialog", { name: BULK.title });
    await userEvent.click(within(dialog).getByRole("button", { name: BULK.confirm }));
  }

  async function openMaskedMenuItem(label: string) {
    await screen.findByText(GUARDED.future);
    await userEvent.click(screen.getByRole("button", { name: ACTIONS.maskedMenu }));
    await userEvent.click(await screen.findByRole("menuitem", { name: label }));
  }

  beforeEach(() => {
    overviewResponder = () => jsonResponse(READING_AT_25);
    eventsResponder = () =>
      jsonResponse(
        makeEventsPage([
          makeTimelineEventView({ id: "read", pageNumber: 10, title: "Уже прочитане" }),
          makeTimelineEventView({ id: "ahead", pageNumber: 30, title: "Таємне вбивство" }),
        ]),
      );
  });

  it("keeps the events behind a skeleton until the reading position has loaded", async () => {
    let resolveOverview: (response: Response) => void = () => undefined;
    overviewResponder = () =>
      new Promise<Response>((resolve) => {
        resolveOverview = resolve;
      });

    const view = renderBlock();
    await waitFor(() => expect(view.queryClient.isFetching()).toBe(1));
    await act(
      () =>
        new Promise<void>((resolve) => {
          setTimeout(resolve, 0);
        }),
    );

    expect(screen.getByRole("status", { name: TIMELINE_STATES.loading })).toBeInTheDocument();
    expect(screen.queryByText("Уже прочитане")).not.toBeInTheDocument();

    resolveOverview(jsonResponse(READING_AT_25));

    expect(await screen.findByRole("button", { name: "Уже прочитане" })).toBeInTheDocument();
  });

  it("explains a reading position failure and shows the events after a retry", async () => {
    let overviewCalls = 0;
    overviewResponder = () =>
      overviewCalls++ === 0 ? jsonResponse({ message: "boom" }, 500) : jsonResponse(READING_AT_25);

    renderBlock();

    expect(await screen.findByText(messages.timeline.readerState.error)).toBeInTheDocument();
    expect(screen.queryByText("Уже прочитане")).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: messages.common.contentState.tryAgain }),
    );

    expect(await screen.findByRole("button", { name: "Уже прочитане" })).toBeInTheDocument();
  });

  it("announces a single reveal and returns focus to its reveal button after Hide", async () => {
    renderBlock();

    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
    expect(screen.getByText(messages.common.spoiler.revealed)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: GUARDED.hide }));

    expect(screen.queryByRole("button", { name: "Таємне вбивство" })).not.toBeInTheDocument();
    expect(screen.getByText(messages.common.spoiler.concealed)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: GUARDED.reveal })).toHaveFocus());
  });

  it("forgets a reveal once the block is mounted again", async () => {
    const view = renderBlock();
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("button", { name: "Таємне вбивство" });

    view.unmount();
    renderBlock();

    expect(await screen.findByText(GUARDED.future)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Таємне вбивство" })).not.toBeInTheDocument();
  });

  it("masks a revealed event again after switching to another line and back", async () => {
    timelinesResponder = () => jsonResponse(TWO_LINES);
    eventsResponder = (params) =>
      jsonResponse(
        makeEventsPage(
          params.get("timelineId") === "line-2"
            ? [
                makeTimelineEventView({
                  id: "other",
                  pageNumber: 20,
                  timelineId: "line-2",
                  title: "Подія лінії Б",
                }),
              ]
            : [
                makeTimelineEventView({ id: "read", pageNumber: 10, title: "Уже прочитане" }),
                makeTimelineEventView({ id: "ahead", pageNumber: 30, title: "Таємне вбивство" }),
              ],
        ),
      );

    renderBlock("?timelineId=line-1");
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("button", { name: "Таємне вбивство" });
    await openLinePicker();
    await userEvent.click(screen.getByRole("option", { name: "Лінія Б 3" }));
    await screen.findByRole("button", { name: "Подія лінії Б" });
    await openLinePicker();
    await userEvent.click(screen.getByRole("option", { name: "Лінія А 3" }));

    expect(await screen.findByRole("button", { name: "Уже прочитане" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: GUARDED.reveal })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Таємне вбивство" })).not.toBeInTheDocument();
  });

  it.each<[string, Partial<TimelineEventView>]>([
    ["edited", { updatedAt: "2026-02-01T00:00:00.000Z" }],
    ["marked as a spoiler", { isSpoiler: true }],
  ])("masks a revealed event again once a refetch brings it back %s", async (_case, change) => {
    let refetchedChange: Partial<TimelineEventView> = {};
    eventsResponder = () =>
      jsonResponse(
        makeEventsPage([
          makeTimelineEventView({ id: "read", pageNumber: 10, title: "Уже прочитане" }),
          makeTimelineEventView({
            id: "ahead",
            pageNumber: 30,
            title: "Таємне вбивство",
            ...refetchedChange,
          }),
        ]),
      );
    const { queryClient } = renderBlock();
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("button", { name: "Таємне вбивство" });

    refetchedChange = change;
    await act(() => queryClient.invalidateQueries({ queryKey: timelineKeys.events("book-1") }));

    expect(await screen.findByRole("button", { name: GUARDED.reveal })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Таємне вбивство" })).not.toBeInTheDocument();
  });

  it("keeps a reveal through a refetch that brings the event back unchanged", async () => {
    let readTitle = "Уже прочитане";
    eventsResponder = () =>
      jsonResponse(
        makeEventsPage([
          makeTimelineEventView({ id: "read", pageNumber: 10, title: readTitle }),
          makeTimelineEventView({ id: "ahead", pageNumber: 30, title: "Таємне вбивство" }),
        ]),
      );
    const { queryClient } = renderBlock();
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("button", { name: "Таємне вбивство" });

    readTitle = "Уже прочитане вдруге";
    await act(() => queryClient.invalidateQueries({ queryKey: timelineKeys.events("book-1") }));

    expect(await screen.findByRole("button", { name: "Уже прочитане вдруге" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
  });

  it("requests every line revealed once the reader confirms the bulk reveal", async () => {
    renderBlock();
    await screen.findByText(GUARDED.future);

    await userEvent.click(screen.getByRole("button", { name: BULK.action }));
    const dialog = await screen.findByRole("alertdialog", { name: BULK.title });
    expect(
      within(dialog).getByText(BULK.description.replace("{scope}", BULK.allLines)),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: BULK.confirm }));

    await waitFor(() => expect(lastEventsParams().get("revealAll")).toBe("true"));
    expect(lastEventsParams().has("revealTimelineId")).toBe(false);
    expect(await screen.findByRole("button", { name: "Таємне вбивство" })).toBeInTheDocument();
    expect(screen.getByText(BULK.active)).toBeInTheDocument();
  });

  it("asks for the lines with every line revealed while the bulk reveal is active", async () => {
    renderBlock();
    await screen.findByText(GUARDED.future);

    await confirmBulkReveal();

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) =>
          String(url).endsWith("/books/book-1/timelines?revealAll=true"),
        ),
      ).toBe(true),
    );
  });

  it("requests only the selected line revealed in bulk", async () => {
    timelinesResponder = () => jsonResponse(TWO_LINES);
    eventsResponder = () =>
      jsonResponse(
        makeEventsPage([
          makeTimelineEventView({
            id: "ahead",
            pageNumber: 30,
            timelineId: "line-2",
            title: "Таємне вбивство",
          }),
        ]),
      );

    renderBlock("?timelineId=line-2");
    await screen.findByText(GUARDED.future);

    await userEvent.click(screen.getByRole("button", { name: BULK.action }));
    const dialog = await screen.findByRole("alertdialog", { name: BULK.title });
    expect(
      within(dialog).getByText(BULK.description.replace("{scope}", "Лінія Б")),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: BULK.confirm }));

    await waitFor(() => expect(lastEventsParams().get("revealTimelineId")).toBe("line-2"));
    expect(lastEventsParams().has("revealAll")).toBe(false);
  });

  it("drops the bulk request and every single reveal on Hide spoilers", async () => {
    renderBlock();
    await userEvent.click(await screen.findByRole("button", { name: GUARDED.reveal }));
    await screen.findByRole("button", { name: "Таємне вбивство" });
    await confirmBulkReveal();
    await waitFor(() => expect(lastEventsParams().get("revealAll")).toBe("true"));

    await userEvent.click(await screen.findByRole("button", { name: BULK.restore }));

    expect(await screen.findByText(GUARDED.future)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Таємне вбивство" })).not.toBeInTheDocument();
    await waitFor(() => expect(lastEventsParams().has("revealAll")).toBe(false));
    expect(screen.getByRole("button", { name: BULK.action })).toHaveFocus();
  });

  it("ends the bulk reveal when another line is picked", async () => {
    timelinesResponder = () => jsonResponse(TWO_LINES);

    renderBlock();
    await screen.findByText(GUARDED.future);
    await confirmBulkReveal();
    expect(await screen.findByText(BULK.active)).toBeInTheDocument();

    await openLinePicker();
    await userEvent.click(screen.getByRole("option", { name: "Лінія Б 3" }));

    await waitFor(() => expect(lastEventsParams().get("timelineId")).toBe("line-2"));
    expect(lastEventsParams().has("revealAll")).toBe(false);
    expect(lastEventsParams().has("revealTimelineId")).toBe(false);
    expect(screen.getByRole("button", { name: BULK.action })).toBeInTheDocument();
    expect(screen.queryByText(BULK.active)).not.toBeInTheDocument();
  });

  it("gives a masked event a generic menu label", async () => {
    renderBlock();

    expect(await screen.findByRole("button", { name: ACTIONS.maskedMenu })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Дії події «Таємне вбивство»" }),
    ).not.toBeInTheDocument();
  });

  it("asks before opening the editor of a masked event and sends nothing on cancel", async () => {
    renderBlock();
    await screen.findByText(GUARDED.future);
    const callsBeforeEdit = fetchMock.mock.calls.length;

    await openMaskedMenuItem(ACTIONS.edit);

    const boundary = await screen.findByRole("alertdialog", { name: EDIT_BOUNDARY.title });
    expect(within(boundary).getByText(EDIT_BOUNDARY.description)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Назва події/)).not.toBeInTheDocument();

    await userEvent.click(within(boundary).getByRole("button", { name: CANCEL }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.queryByLabelText(/Назва події/)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.slice(callsBeforeEdit)).toEqual([]);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: ACTIONS.maskedMenu })).toHaveFocus(),
    );
  });

  it("asks to delete a masked event without naming it", async () => {
    renderBlock();

    await openMaskedMenuItem(ACTIONS.delete);

    const dialog = await screen.findByRole("alertdialog", { name: DELETE.title });
    expect(within(dialog).getByText(DELETE.description)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("Таємне вбивство");
  });
});
