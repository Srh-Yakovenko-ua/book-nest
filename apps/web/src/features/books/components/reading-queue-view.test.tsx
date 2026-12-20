import "@testing-library/jest-dom/vitest";

import type {
  OwnershipStatus,
  ReadingQueueItemView,
  ReadingQueueSummaryView,
  ReadingQueueVolumeSummaryView,
  SeriesOrderIssuesView,
} from "@app/shared";
import type { OnUrlUpdateFunction } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { Toaster } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { registerAuthBridge } from "@/lib/auth-bridge";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeSeriesView } from "../../series/model/series.fixtures";
import { readingQueueKeys } from "../api/reading-queue-keys";
import { makeQueueVolumeSummary } from "../model/queue-volume.fixtures";
import { makeBookView } from "./book-details.fixtures";
import { ReadingQueueView } from "./reading-queue-view";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

function renderQueue(searchParams = "", onUrlUpdate?: OnUrlUpdateFunction) {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory onUrlUpdate={onUrlUpdate} searchParams={searchParams}>
      <ReadingQueueView />
    </NuqsTestingAdapter>,
  );
}

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

const copy = messages.readingQueue;
const intents = messages.books.details.reading.intents;
const stats = messages.readingQueue.stats;
const filters = messages.common.filters;
const pageRange = messages.books.library.filters.range;
const readingStatus = messages.books.readingStatus.options;
const volume = messages.readingQueue.volume;
const summaryError = messages.common.summaryError;
const collectionSearch = messages.common.collection.search;
const contentState = messages.common.contentState;

const translateResults = createTranslator({
  locale: "uk",
  messages,
  namespace: "readingQueue.results",
});

const AVAILABLE_OWNERSHIP: OwnershipStatus[] = ["owned", "borrowed_from_someone"];

const genresFixture = [
  {
    groupKey: "fiction",
    groupName: "Художня література",
    id: "genre-fantasy",
    isDefault: true,
    key: "fantasy",
    name: "Фентезі",
  },
];

const emptyPage = { items: [], page: 1, pagesCount: 0, pageSize: 20, totalCount: 0 };

let libraryTotal: number;
let respondToOverview: () => Response;

function countOwnership(items: ReadingQueueItemView[], status: OwnershipStatus): number {
  return items.filter((item) => item.book.ownershipStatus === status).length;
}

function issuesView(seriesInQueueWithIssuesCount = 0): SeriesOrderIssuesView {
  return { items: [], queueVersion: "queue-v1", seriesInQueueWithIssuesCount, total: 0 };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function libraryOverview(total: number) {
  return {
    recentlyAdded: [],
    summary: {
      borrowed: 0,
      favorites: 0,
      finished: 0,
      inTransit: 0,
      reading: 0,
      series: 0,
      solo: 0,
      total,
      wantToBuy: 0,
      wantToRead: 0,
    },
    topGenres: [],
    topTags: [],
  };
}

function mixedAvailabilityItems(): ReadingQueueItemView[] {
  return [
    queueItemWith(1, { id: "book-1", ownershipStatus: "owned", title: "Доступна" }),
    queueItemWith(2, { id: "book-2", ownershipStatus: "want_to_buy", title: "Ще не куплена" }),
    queueItemWith(3, {
      hasUnreadEarlierSeriesParts: true,
      id: "book-3",
      ownershipStatus: "owned",
      partNumber: 2,
      series: makeSeriesView(),
      title: "Друга частина",
    }),
  ];
}

function mockQueue(
  items: ReadingQueueItemView[],
  volume: ReadingQueueVolumeSummaryView = makeQueueVolumeSummary(),
) {
  mockQueueFetch(
    (url) => Promise.resolve(jsonResponse(serverQueueView(items, url))),
    items,
    volume,
  );
}

function mockQueueFetch(
  respond: (url: string) => Promise<Response>,
  items: ReadingQueueItemView[] = [],
  volume: ReadingQueueVolumeSummaryView = makeQueueVolumeSummary(),
) {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/books/overview")) return Promise.resolve(respondToOverview());
      if (url.includes("/api/reading-queue/summary")) {
        return Promise.resolve(jsonResponse(summaryOf(items)));
      }
      if (url.includes("/api/reading-queue/volume-summary")) {
        return Promise.resolve(jsonResponse(volume));
      }
      if (url.includes("/api/reading-queue/series-order-issues")) {
        return Promise.resolve(jsonResponse(issuesView()));
      }
      if (url.includes("/api/reading-queue")) return respond(url);
      if (url.includes("/api/genres")) return Promise.resolve(jsonResponse(genresFixture));
      if (url.includes("/recent")) return Promise.resolve(jsonResponse([]));
      if (
        url.includes("/api/tags") ||
        url.includes("/api/authors") ||
        url.includes("/api/publishers")
      ) {
        return Promise.resolve(jsonResponse(emptyPage));
      }
      return Promise.reject(new Error(`unexpected fetch: ${url}`));
    }),
  );
}

function queueItem(position: number, id: string, title: string): ReadingQueueItemView {
  return { book: makeBookView({ id, isInReadingQueue: true, title }), position };
}

function queueItemWith(
  position: number,
  overrides: Parameters<typeof makeBookView>[0],
): ReadingQueueItemView {
  return { book: makeBookView({ isInReadingQueue: true, ...overrides }), position };
}

function queueView(items: ReadingQueueItemView[]) {
  return {
    count: items.length,
    items,
    totalCount: items.length,
    totalPagesCount: items.reduce((sum, item) => sum + (item.book.pagesCount ?? 0), 0),
  };
}

function serverQueueView(items: ReadingQueueItemView[], url: string) {
  const params = new URL(url, "http://localhost").searchParams;
  const search = params.get("q")?.trim().toLowerCase() ?? "";
  const priorities = params.getAll("priority").flatMap((value) => value.split(","));
  const matching = items.filter((item) => {
    if (search !== "" && !item.book.title.toLowerCase().includes(search)) return false;
    if (priorities.length === 0) return true;
    return item.book.queuePriority !== null && priorities.includes(item.book.queuePriority);
  });
  return { ...queueView(matching), totalCount: items.length };
}

function statCard(label: string): HTMLElement {
  const found = screen.getByText(label).closest('[data-slot="stat-card"]');
  if (found === null) throw new Error(`Stat card not found: ${label}`);
  return found as HTMLElement;
}

function summaryOf(items: ReadingQueueItemView[]): ReadingQueueSummaryView {
  const available = items.filter((item) => AVAILABLE_OWNERSHIP.includes(item.book.ownershipStatus));
  const availableNow = available.filter((item) => item.book.hasUnreadEarlierSeriesParts !== true);
  const seriesBooks = items.filter((item) => item.book.series !== null);
  const seriesIds = new Set(
    items.flatMap((item) => (item.book.series === null ? [] : [item.book.series.id])),
  );

  return {
    availableNowCount: availableNow.length,
    blockedBySeriesOrderCount: available.length - availableNow.length,
    seriesBooksCount: seriesBooks.length,
    seriesInQueueCount: seriesIds.size,
    standaloneBooksCount: items.length - seriesBooks.length,
    totalCount: items.length,
    unavailableByOwnership: {
      inTransit: countOwnership(items, "in_transit"),
      lentToSomeone: countOwnership(items, "lent_to_someone"),
      none: countOwnership(items, "none"),
      wantToBuy: countOwnership(items, "want_to_buy"),
    },
    unavailableCount: items.length - available.length,
  };
}

function twoPriorityItems(): ReadingQueueItemView[] {
  return [
    queueItemWith(1, { id: "book-1", queuePriority: "high", title: "Пріоритетна" }),
    queueItemWith(2, { id: "book-2", queuePriority: "low", title: "Звичайна" }),
  ];
}

beforeEach(() => {
  libraryTotal = 3;
  respondToOverview = () => jsonResponse(libraryOverview(libraryTotal));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("ReadingQueueView", () => {
  it("shows a busy skeleton while the queue is loading", () => {
    mockQueueFetch(() => new Promise<Response>(() => {}));

    renderQueue();

    expect(document.querySelector("[aria-busy]")).toBeInTheDocument();
    expect(screen.queryByText(copy.empty.title)).not.toBeInTheDocument();
  });

  it("shows an error state with a retry action when the queue fails to load", async () => {
    mockQueueFetch(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));

    renderQueue();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(copy.error.title);
    expect(screen.getByRole("button", { name: copy.error.retry })).toBeInTheDocument();
  });

  it("shows the empty-queue state when the queue has no books", async () => {
    mockQueue([]);

    renderQueue();

    expect(await screen.findByText(copy.empty.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.noSearchResults.title)).not.toBeInTheDocument();
  });

  it("lists the queued books with their positions", async () => {
    mockQueue([queueItem(1, "book-1", "Перша книга"), queueItem(2, "book-2", "Друга книга")]);

    renderQueue();

    expect(await screen.findByText("#1")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();
    expect(screen.getByText("Друга книга")).toBeInTheDocument();
  });

  it("shows the no-results state instead of the list when a search matches nothing", async () => {
    mockQueue([queueItem(1, "book-1", "Перша книга"), queueItem(2, "book-2", "Друга книга")]);

    renderQueue("?q=zzzzzz");

    expect(
      await screen.findByRole("heading", { name: contentState.search.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(contentState.search.description)).toBeInTheDocument();
    expect(screen.queryByText("#2")).not.toBeInTheDocument();
    expect(screen.queryByText(copy.empty.title)).not.toBeInTheDocument();
  });

  it("hands the search to the endpoint instead of narrowing in the browser", async () => {
    mockQueue([queueItem(1, "book-1", "Перша книга")]);

    renderQueue("?q=перша");
    await screen.findByText("#1");

    const requested = vi
      .mocked(fetch)
      .mock.calls.map(([input]) => String(input))
      .filter((url) => url.includes("/api/reading-queue?"));
    expect(requested.some((url) => url.includes("q=%D0%BF%D0%B5%D1%80%D1%88%D0%B0"))).toBe(true);
  });

  it("surfaces the reading-now badge after starting a book that stays in the queue", async () => {
    const queuedBook = makeBookView({
      id: "book-1",
      isInReadingQueue: true,
      readingStatus: "not_started",
      title: "Перша книга",
    });
    const startedBook = makeBookView({
      id: "book-1",
      isInReadingQueue: true,
      readingStatus: "reading",
      title: "Перша книга",
    });

    let started = false;

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = (init?.method ?? "GET").toUpperCase();
        if (url.includes("/api/genres")) return Promise.resolve(jsonResponse(genresFixture));
        if (url.includes("/start-reading") && method === "POST") {
          started = true;
          return Promise.resolve(jsonResponse(queueView([{ book: startedBook, position: 1 }])));
        }
        if (url.includes("/api/reading-queue/summary")) {
          return Promise.resolve(jsonResponse(summaryOf([{ book: queuedBook, position: 1 }])));
        }
        if (url.includes("/api/reading-queue/series-order-issues")) {
          return Promise.resolve(jsonResponse(issuesView()));
        }
        if (url.includes("/api/reading-queue")) {
          const book = started ? startedBook : queuedBook;
          return Promise.resolve(jsonResponse(queueView([{ book, position: 1 }])));
        }
        return Promise.reject(new Error(`unexpected ${method} ${url}`));
      }),
    );

    renderQueue();

    const article = await screen.findByRole("article");
    expect(within(article).queryByText(copy.item.readingNow)).not.toBeInTheDocument();

    await userEvent.click(within(article).getByRole("button", { name: intents.start }));

    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: copy.start.removeLabel }));
    await userEvent.click(within(dialog).getByRole("button", { name: copy.start.confirm }));

    expect(await screen.findByText(copy.item.readingNow)).toBeInTheDocument();
    expect(within(screen.getByRole("article")).getByText("Перша книга")).toBeInTheDocument();
  });

  it("narrows the queue to matching books when a priority filter is applied", async () => {
    mockQueue(twoPriorityItems());

    renderQueue("?priority=high");

    expect(await screen.findByText("Пріоритетна")).toBeInTheDocument();
    expect(screen.queryByText("Звичайна")).not.toBeInTheDocument();
  });

  it("restores the full queue once the priority filter leaves the url", async () => {
    mockQueue(twoPriorityItems());

    renderQueue();

    expect(await screen.findByText("Звичайна")).toBeInTheDocument();
    expect(screen.getByText("Пріоритетна")).toBeInTheDocument();
  });

  it("omits reading statuses that cannot appear in the queue", async () => {
    mockQueue(twoPriorityItems());

    renderQueue();
    await screen.findByText("Пріоритетна");

    await userEvent.click(screen.getByRole("button", { name: filters.trigger }));
    const dialog = await screen.findByRole("dialog");

    expect(
      within(dialog).getByRole("button", { name: readingStatus.not_started }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: readingStatus.reading }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: readingStatus.finished }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: readingStatus.rereading }),
    ).not.toBeInTheDocument();
  });

  it("disables Apply and names the reason while the typed page range is inverted", async () => {
    mockQueue(twoPriorityItems());

    renderQueue();
    await screen.findByText("Пріоритетна");

    await userEvent.click(screen.getByRole("button", { name: filters.trigger }));
    const dialog = await screen.findByRole("dialog", { name: filters.title });
    const apply = within(dialog).getByRole("button", { name: filters.apply });
    expect(apply).toBeEnabled();

    const pagesFrom = within(dialog).getByRole("textbox", { name: pageRange.pagesMin });
    await userEvent.type(pagesFrom, "500");
    await userEvent.type(within(dialog).getByRole("textbox", { name: pageRange.pagesMax }), "100");

    expect(apply).toBeDisabled();
    expect(pagesFrom).toHaveAccessibleDescription(filters.rangeError);
  });

  it("keeps the drag handle live while the queue carries no filter", async () => {
    mockQueue(twoPriorityItems());

    renderQueue();
    await screen.findByText("Пріоритетна");

    expect(screen.getByText(copy.toolbar.dragHint)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: copy.item.reorderAria.replace("{title}", "Пріоритетна"),
      }),
    ).toBeEnabled();
  });

  it("disables the drag handle and shows an info hint while filtering", async () => {
    mockQueue(twoPriorityItems());

    renderQueue("?priority=high");
    await screen.findByText("Пріоритетна");

    expect(await screen.findByText(copy.toolbar.dragDisabledHint)).toBeInTheDocument();
    expect(screen.queryByText(copy.toolbar.dragHint)).not.toBeInTheDocument();

    const handle = screen.getByRole("button", {
      name: copy.item.reorderAria.replace("{title}", "Пріоритетна"),
    });
    expect(handle).toBeDisabled();
  });

  it("keeps the move controls locked until the full queue replaces the stale search results", async () => {
    const items = [
      queueItem(1, "book-1", "Перший том"),
      queueItem(2, "book-2", "Збірка оповідань"),
      queueItem(3, "book-3", "Другий том"),
    ];
    let releaseFullQueue: (response: Response) => void = () => undefined;
    const fullQueue = new Promise<Response>((resolve) => {
      releaseFullQueue = resolve;
    });
    mockQueueFetch(
      (url) =>
        url.includes("q=") ? Promise.resolve(jsonResponse(serverQueueView(items, url))) : fullQueue,
      items,
    );
    const firstHandleName = copy.item.reorderAria.replace("{title}", "Перший том");

    renderQueue("?q=том");
    await screen.findByText("Перший том");

    await userEvent.click(screen.getByRole("button", { name: collectionSearch.clear }));

    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toHaveValue("");
    expect(screen.queryByText("Збірка оповідань")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: firstHandleName })).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: copy.item.moreActions.replace("{title}", "Перший том") }),
    );
    const moveDown = await screen.findByRole("menuitem", { name: copy.item.moveDown });
    expect(moveDown).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(moveDown);
    await userEvent.keyboard("{Escape}");

    const requestedUrls = vi.mocked(fetch).mock.calls.map(([input]) => String(input));
    expect(requestedUrls.filter((url) => url.includes("/api/reading-queue/reorder"))).toEqual([]);

    releaseFullQueue(jsonResponse(queueView(items)));

    expect(await screen.findByText("Збірка оповідань")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: firstHandleName })).toBeEnabled();
  });

  it("shows the aggregated queue metrics above the list", async () => {
    mockQueue(mixedAvailabilityItems());

    renderQueue();
    await screen.findByText("Доступна");
    expect(await screen.findByText(stats.availableNow.label)).toBeInTheDocument();

    expect(statCard(stats.total.label)).toHaveTextContent(/3\s*книги/);
    expect(statCard(stats.availableNow.label)).toHaveTextContent(/1\s*книга/);
    expect(statCard(stats.unavailable.label)).toHaveTextContent(/1\s*книга/);
  });

  it("leaves the queue unfiltered and draggable while the metrics are shown", async () => {
    mockQueue(mixedAvailabilityItems());

    renderQueue();
    expect(await screen.findByText(stats.unavailable.label)).toBeInTheDocument();

    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.getByText(copy.toolbar.dragHint)).toBeInTheDocument();
    expect(screen.queryByText(copy.toolbar.dragDisabledHint)).not.toBeInTheDocument();
  });

  it("renders the volume block in the sidebar and in the main column with distinct heading ids", async () => {
    mockQueue(
      mixedAvailabilityItems(),
      makeQueueVolumeSummary({
        coverage: { calculatedBooks: 3, ratio: 1, totalBooks: 3 },
        estimate: {
          daysMax: null,
          daysMin: null,
          daysUntilForecast: 19,
          reasonUnavailable: "insufficient_history",
        },
        pages: { invalidBooks: 0, knownRemaining: 900, missingBooks: 0 },
        queueBooksCount: 3,
      }),
    );

    renderQueue();

    const headings = await screen.findAllByRole("heading", { name: volume.title });
    expect(headings).toHaveLength(2);

    const [sidebarId, mainId] = headings.map((heading) => heading.id);
    expect(sidebarId).not.toBe(mainId);
  });

  it("keeps the queue and shows the summary error card when the queue summary fails to load", async () => {
    mockQueue([queueItem(1, "book-1", "Перша книга")]);
    const queueServer = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
        String(input).includes("/api/reading-queue/summary")
          ? Promise.resolve(jsonResponse({ message: "boom" }, 500))
          : queueServer(input, init),
      ),
    );

    renderQueue();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(summaryError.title);
    expect(within(alert).getByRole("button", { name: summaryError.retry })).toBeInTheDocument();
    expect(await screen.findByText("#1")).toBeInTheDocument();
    expect(screen.queryByText(stats.total.label)).not.toBeInTheDocument();
  });
});

describe("ReadingQueueView empty queue", () => {
  it("opens the create form from the empty queue of an account without books", async () => {
    libraryTotal = 0;
    mockQueue([]);
    renderQueue();
    await screen.findByRole("heading", { name: copy.empty.noBooks.title });

    await userEvent.click(screen.getByRole("button", { name: messages.books.firstBook.cta }));

    expect(routerPush).toHaveBeenCalledWith("/books/new");
  });

  it("drops the header add button while the account has no books", async () => {
    libraryTotal = 0;
    mockQueue([]);
    renderQueue();
    await screen.findByRole("heading", { name: copy.empty.noBooks.title });

    expect(screen.queryByRole("button", { name: copy.addBook })).not.toBeInTheDocument();
  });

  it("drops the all-books link while the account has no books", async () => {
    libraryTotal = 0;
    mockQueue([]);
    renderQueue();
    await screen.findByRole("heading", { name: copy.empty.noBooks.title });

    expect(screen.queryByRole("button", { name: copy.empty.secondary })).not.toBeInTheDocument();
  });

  it("opens the queue picker from the empty queue when the library has books", async () => {
    mockQueue([]);
    renderQueue();
    await screen.findByRole("heading", { name: copy.empty.title });

    await userEvent.click(screen.getByRole("button", { name: copy.empty.cta }));

    expect(await screen.findByRole("dialog", { name: copy.add.title })).toBeInTheDocument();
  });

  it("keeps the search toolbar when a search runs over an empty queue", async () => {
    mockQueue([]);
    renderQueue("?q=x");

    expect(await screen.findByRole("textbox", { name: copy.toolbar.searchLabel })).toHaveValue("x");
  });

  it("shows no drag hint when a search runs over an empty queue", async () => {
    mockQueue([]);
    renderQueue("?q=x");
    await screen.findByRole("textbox", { name: copy.toolbar.searchLabel });

    expect(screen.queryByText(copy.toolbar.dragHint)).not.toBeInTheDocument();
    expect(screen.queryByText(copy.toolbar.dragDisabledHint)).not.toBeInTheDocument();
  });

  it("shows the retryable error instead of the empty queue when the library check fails", async () => {
    respondToOverview = () => jsonResponse({ message: "boom" }, 500);
    mockQueue([]);
    renderQueue();

    const alert = await screen.findByRole("alert");

    expect(alert).toHaveTextContent(copy.error.title);
    expect(within(alert).getByRole("button", { name: copy.error.retry })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: copy.empty.title })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: copy.empty.noBooks.title }),
    ).not.toBeInTheDocument();
  });

  it("asks for the library again from the failed check and shows the empty queue once it answers", async () => {
    let overviewRequests = 0;
    respondToOverview = () => {
      overviewRequests += 1;
      return overviewRequests === 1
        ? jsonResponse({ message: "boom" }, 500)
        : jsonResponse(libraryOverview(libraryTotal));
    };
    mockQueue([]);
    renderQueue();

    const alert = await screen.findByRole("alert");
    await userEvent.click(within(alert).getByRole("button", { name: copy.error.retry }));

    expect(await screen.findByRole("heading", { name: copy.empty.title })).toBeInTheDocument();
    expect(overviewRequests).toBe(2);
  });
});

describe("ReadingQueueView collection controls", () => {
  it("hides the search and the filters over a queue that failed to load with nothing applied", async () => {
    mockQueueFetch(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));

    renderQueue();
    await screen.findByRole("alert");

    expect(
      screen.queryByRole("textbox", { name: copy.toolbar.searchLabel }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: filters.trigger })).not.toBeInTheDocument();
  });

  it("keeps the applied search and the filters above a queue that failed to load", async () => {
    mockQueueFetch(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));

    renderQueue("?q=x");
    await screen.findByRole("alert");

    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toHaveValue("x");
    expect(screen.getByRole("button", { name: filters.trigger })).toBeInTheDocument();
  });

  it("counts the whole queue in the results line while nothing narrows it", async () => {
    mockQueue(twoPriorityItems());

    renderQueue();

    expect(await screen.findByText(translateResults("total", { count: 2 }))).toBeInTheDocument();
  });

  it("counts only the matching books in the results line, not the whole queue", async () => {
    mockQueue(twoPriorityItems());

    renderQueue("?priority=high");

    expect(await screen.findByText(translateResults("found", { count: 1 }))).toBeInTheDocument();
  });

  it("clears only the search from a search that matches nothing", async () => {
    mockQueue(twoPriorityItems());
    const urls: string[] = [];
    renderQueue("?q=zzzzzz", (event) => urls.push(event.queryString));
    await screen.findByRole("heading", { name: contentState.search.title });
    expect(
      screen.queryByRole("button", { name: contentState.clearAllCriteria }),
    ).not.toBeInTheDocument();

    const noResultsAction = screen.getAllByRole("button", { name: collectionSearch.clear }).at(-1);
    if (noResultsAction === undefined) throw new Error("no clear-search action in the no-results");
    await userEvent.click(noResultsAction);

    expect(await screen.findByText("Звичайна")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toHaveValue("");
    await waitFor(() => expect(urls).toEqual([""]));
  });

  it("clears the search and every filter in one URL update when the filters leave nothing", async () => {
    mockQueue(twoPriorityItems());
    const urls: string[] = [];
    renderQueue("?q=звич&priority=high", (event) => urls.push(event.queryString));
    await screen.findByText(copy.noSearchResults.title);

    await userEvent.click(screen.getByRole("button", { name: contentState.clearAllCriteria }));

    expect(await screen.findByText("Пріоритетна")).toBeInTheDocument();
    expect(screen.getByText("Звичайна")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: copy.toolbar.searchLabel })).toHaveValue("");
    await waitFor(() => expect(urls).toEqual([""]));
  });

  it("names the filters and resets only them when a filter leaves nothing", async () => {
    mockQueue([queueItemWith(1, { id: "book-1", queuePriority: "low", title: "Звичайна" })]);
    const urls: string[] = [];
    renderQueue("?priority=high", (event) => urls.push(event.queryString));

    expect(await screen.findByText(contentState.filters.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.noSearchResults.title)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: contentState.resetFilters }));

    expect(await screen.findByText("Звичайна")).toBeInTheDocument();
    await waitFor(() => expect(urls).toEqual([""]));
  });

  it("keeps the queue summary above a queue that failed to load", async () => {
    mockQueueFetch(
      () => Promise.resolve(jsonResponse({ message: "boom" }, 500)),
      [queueItem(1, "book-1", "Перша книга")],
    );

    renderQueue();
    await screen.findByRole("alert");

    expect(await screen.findByText(stats.total.label)).toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("owns a failed queue and a failed summary in one error and asks for both again", async () => {
    mockQueueFetch(() => Promise.resolve(jsonResponse({ message: "boom" }, 500)));
    const queueServer = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
        String(input).includes("/api/reading-queue/summary")
          ? Promise.resolve(jsonResponse({ message: "boom" }, 500))
          : queueServer(input, init),
      ),
    );
    const requestsTo = (pathname: string) =>
      vi
        .mocked(fetch)
        .mock.calls.filter(
          ([input]) => new URL(String(input), "http://localhost").pathname === pathname,
        ).length;

    const { queryClient } = renderQueue();
    await waitFor(() =>
      expect(queryClient.getQueryState(readingQueueKeys.summary)?.status).toBe("error"),
    );

    expect(await screen.findAllByRole("alert")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent(copy.error.title);
    expect(screen.queryByText(summaryError.title)).not.toBeInTheDocument();

    await userEvent.click(
      within(screen.getByRole("alert")).getByRole("button", { name: copy.error.retry }),
    );

    await waitFor(() => expect(requestsTo("/api/reading-queue/summary")).toBe(2));
    expect(requestsTo("/api/reading-queue")).toBe(2);
  });

  it("keeps a single toolbar while the library check runs under a search over an empty queue", async () => {
    mockQueue([]);
    const queueServer = globalThis.fetch;
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
        String(input).includes("/api/books/overview")
          ? new Promise<Response>(() => {})
          : queueServer(input, init),
      ),
    );

    renderQueue("?q=x");

    expect(await screen.findByRole("textbox", { name: copy.toolbar.searchLabel })).toHaveValue("x");
    expect(document.querySelector("[aria-busy]")).toBeInTheDocument();
    expect(screen.queryByText(messages.common.collection.results.loading)).not.toBeInTheDocument();
  });
});

describe("ReadingQueueView search debounce", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks the queue endpoint once, 300 ms after the last of several fast keystrokes", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    mockQueue(twoPriorityItems());
    const searchedQueries = () =>
      vi
        .mocked(fetch)
        .mock.calls.map(([input]) => new URL(String(input), "http://localhost"))
        .filter((url) => url.pathname === "/api/reading-queue" && url.searchParams.has("q"))
        .map((url) => url.searchParams.get("q"));
    renderQueue();
    await screen.findByText("Звичайна");

    await user.type(screen.getByRole("textbox", { name: copy.toolbar.searchLabel }), "звич");
    await act(() => vi.advanceTimersByTimeAsync(299));
    expect(searchedQueries()).toEqual([]);

    await act(() => vi.advanceTimersByTimeAsync(1));
    await waitFor(() => expect(searchedQueries()).toEqual(["звич"]));
  });
});

describe("ReadingQueueView removal", () => {
  const REMOVAL_BOOK_ID = "cccccccc-cccc-4ccc-8ccc-000000000001";
  const plainItem = queueItemWith(1, { id: REMOVAL_BOOK_ID, title: "Звичайна" });
  const prioritizedItem = queueItemWith(1, {
    id: REMOVAL_BOOK_ID,
    queuePriority: "high",
    queuePriorityReason: "book_club",
    title: "Пріоритетна",
  });

  beforeEach(() => {
    registerAuthBridge({
      getAccessToken: () => null,
      getUserId: () => "dddddddd-dddd-4ddd-8ddd-000000000001",
      onRefreshFailed: () => undefined,
      refresh: () => Promise.reject(new Error("no refresh")),
    });
  });

  afterEach(() => {
    clearRecoveryFeedback();
  });

  function stubMutableQueue(initial: ReadingQueueItemView[]) {
    let items = initial;
    const fetchSpy = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      if (url.includes("/api/books/overview")) return Promise.resolve(respondToOverview());
      if (url.includes("/api/reading-queue/summary")) {
        return Promise.resolve(jsonResponse(summaryOf(items)));
      }
      if (url.includes("/api/reading-queue/volume-summary")) {
        return Promise.resolve(jsonResponse(makeQueueVolumeSummary()));
      }
      if (url.includes("/api/reading-queue/series-order-issues")) {
        return Promise.resolve(jsonResponse(issuesView()));
      }
      if (url.includes("/api/reading-queue") && method === "DELETE") {
        const removedAt = items.findIndex((item) => url.includes(item.book.id));
        const removedId = items[removedAt]?.book.id;
        items = items.filter((item) => !url.includes(item.book.id));
        return Promise.resolve(
          jsonResponse({
            ...queueView(items),
            removed: { bookId: removedId, guardVersion: 1, previousPosition: removedAt + 1 },
          }),
        );
      }
      if (url.includes("/api/reading-queue") && method === "POST") {
        items = initial;
        return Promise.resolve(jsonResponse(queueView(items)));
      }
      if (url.includes("/api/reading-queue"))
        return Promise.resolve(jsonResponse(queueView(items)));
      if (url.includes("/api/genres")) return Promise.resolve(jsonResponse(genresFixture));
      if (url.includes("/recent")) return Promise.resolve(jsonResponse([]));
      if (
        url.includes("/api/tags") ||
        url.includes("/api/authors") ||
        url.includes("/api/publishers")
      ) {
        return Promise.resolve(jsonResponse(emptyPage));
      }
      return Promise.reject(new Error(`unexpected ${method} ${url}`));
    });
    vi.stubGlobal("fetch", fetchSpy);
    return fetchSpy;
  }

  function callsWith(fetchSpy: ReturnType<typeof stubMutableQueue>, method: string) {
    return fetchSpy.mock.calls.filter(
      ([url, init]) =>
        String(url).includes("/api/reading-queue") &&
        (init?.method ?? "GET").toUpperCase() === method,
    );
  }

  async function chooseRemove(title: string) {
    const article = await screen.findByRole("article");
    await userEvent.click(
      within(article).getByRole("button", {
        name: copy.item.moreActions.replace("{title}", title),
      }),
    );
    await userEvent.click(await screen.findByRole("menuitem", { name: copy.item.remove }));
  }

  function queueWithToaster() {
    return renderWithProviders(
      <NuqsTestingAdapter hasMemory searchParams="">
        <ReadingQueueView />
        <Toaster />
      </NuqsTestingAdapter>,
    );
  }

  it("asks for confirmation before removing a book with priority settings", async () => {
    const fetchSpy = stubMutableQueue([prioritizedItem]);
    queueWithToaster();

    await chooseRemove("Пріоритетна");

    expect(
      await screen.findByRole("alertdialog", { name: copy.remove.confirm.title }),
    ).toBeInTheDocument();
    expect(callsWith(fetchSpy, "DELETE")).toHaveLength(0);
  });

  it("removes a book with priority settings once the removal is confirmed", async () => {
    const fetchSpy = stubMutableQueue([prioritizedItem]);
    queueWithToaster();

    await chooseRemove("Пріоритетна");
    const confirm = await screen.findByRole("alertdialog", { name: copy.remove.confirm.title });
    await userEvent.click(
      within(confirm).getByRole("button", { name: copy.remove.confirm.confirm }),
    );

    await waitFor(() => expect(callsWith(fetchSpy, "DELETE")).toHaveLength(1));
    expect(await screen.findByText(copy.remove.toast)).toBeInTheDocument();
  });

  it("removes a book without priority settings at once and offers to return it", async () => {
    const fetchSpy = stubMutableQueue([plainItem]);
    queueWithToaster();

    await chooseRemove("Звичайна");

    expect(await screen.findByText(copy.remove.toast)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: copy.remove.returnAction })).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(callsWith(fetchSpy, "DELETE")).toHaveLength(1);
  });

  it("puts the book back in the queue from the toast", async () => {
    const fetchSpy = stubMutableQueue([plainItem]);
    queueWithToaster();

    await chooseRemove("Звичайна");
    await userEvent.click(await screen.findByRole("button", { name: copy.remove.returnAction }));

    await waitFor(() => expect(callsWith(fetchSpy, "POST")).toHaveLength(1));
    const [, init] = callsWith(fetchSpy, "POST")[0] ?? [];
    expect(JSON.parse(String(init?.body))).toMatchObject({ bookId: REMOVAL_BOOK_ID });
    expect(await screen.findByRole("link", { name: "Звичайна" })).toBeInTheDocument();
  });
});

describe("ReadingQueueView stale start", () => {
  it("shows the stale-start message and refreshes the queue to the server state", async () => {
    const queuedBook = makeBookView({
      id: "book-1",
      isInReadingQueue: true,
      readingStatus: "not_started",
      title: "Перша книга",
    });
    const startedElsewhere = makeBookView({
      id: "book-1",
      isInReadingQueue: true,
      readingStatus: "reading",
      title: "Перша книга",
    });
    let staleStartSent = false;

    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = (init?.method ?? "GET").toUpperCase();
        if (url.includes("/api/genres")) return Promise.resolve(jsonResponse(genresFixture));
        if (url.includes("/start-reading") && method === "POST") {
          staleStartSent = true;
          return Promise.resolve(
            jsonResponse(
              { code: "READING_QUEUE_STALE_START", message: "Queue start is stale" },
              409,
            ),
          );
        }
        if (url.includes("/api/reading-queue/summary")) {
          return Promise.resolve(jsonResponse(summaryOf([{ book: queuedBook, position: 1 }])));
        }
        if (url.includes("/api/reading-queue/series-order-issues")) {
          return Promise.resolve(jsonResponse(issuesView()));
        }
        if (url.includes("/api/reading-queue")) {
          const book = staleStartSent ? startedElsewhere : queuedBook;
          return Promise.resolve(jsonResponse(queueView([{ book, position: 1 }])));
        }
        return Promise.reject(new Error(`unexpected ${method} ${url}`));
      }),
    );

    renderQueue();

    const article = await screen.findByRole("article");
    await userEvent.click(within(article).getByRole("button", { name: intents.start }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: copy.start.confirm }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(copy.start.stale);
    expect(await screen.findByText(copy.item.readingNow)).toBeInTheDocument();
  });
});
