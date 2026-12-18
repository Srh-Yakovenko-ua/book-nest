import "@testing-library/jest-dom/vitest";

import type { BookOrderHistorySummaryView } from "@app/shared";
import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { deliveryKeys } from "../api/delivery-keys";
import { DeliveryHistory } from "./delivery-history";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

const history = messages.delivery.history;
const clearAllLabel = messages.common.filters.clearAll;
const clearAllCriteriaLabel = messages.common.contentState.clearAllCriteria;
const clearSearchLabel = messages.common.collection.search.clear;
const HISTORY_PATHS = {
  list: "/api/delivery/books/history",
  summary: "/api/delivery/books/history/summary",
} as const;
const fetchMock = vi.fn();

let failingPaths: string[];
let summary: BookOrderHistorySummaryView;

mockIntersectionObserver();

function emptySummary(): BookOrderHistorySummaryView {
  return {
    cancelledBooksCount: 0,
    cancelledOrdersCount: 0,
    completedOrdersCount: 0,
    completedWithCancellationsCount: 0,
    completedWithoutCancellationsCount: 0,
    latestReceipt: null,
    receivedBooksCount: 0,
    receivedOrdersCount: 0,
    receivedSeriesBooksCount: 0,
    receivedSeriesCount: 0,
    receivedShipmentsCount: 0,
    receivedStandaloneBooksCount: 0,
  };
}

function historyRequests(): URL[] {
  return requestsTo(HISTORY_PATHS.list);
}

function historyWithOrders(): BookOrderHistorySummaryView {
  return { ...emptySummary(), cancelledOrdersCount: 1, receivedOrdersCount: 2 };
}

function jsonResponse(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function renderHistory(searchParams = "") {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <DeliveryHistory />
    </NuqsTestingAdapter>,
  );
}

function requestsTo(pathname: string): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === pathname);
}

beforeEach(() => {
  failingPaths = [];
  summary = emptySummary();
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const { pathname } = new URL(String(input), "http://localhost");
    if (failingPaths.includes(pathname)) return jsonResponse({}, 500);
    if (pathname === "/api/profile/settings") return jsonResponse(defaultUserProfileSettings);
    if (pathname === HISTORY_PATHS.summary) return jsonResponse(summary);
    if (pathname === "/api/delivery/books/history/outcome") {
      return jsonResponse({ seriesInsights: [], unreadReceived: null });
    }
    if (pathname === "/api/delivery/books/history/facets") {
      return jsonResponse({ services: [], stores: [] });
    }
    if (pathname === HISTORY_PATHS.list) {
      return jsonResponse({
        items: [],
        page: 1,
        pagesCount: 0,
        pageSize: 20,
        totalBooksCount: 0,
        totalCount: 0,
      });
    }
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("DeliveryHistory on a clean account", () => {
  it("hides the summary cards and the latest receipt block", async () => {
    renderHistory();

    await screen.findByText(history.states.empty.received.title);

    expect(screen.queryByText(history.summary.completed.label)).not.toBeInTheDocument();
    expect(screen.queryByText(history.latestReceipt.title)).not.toBeInTheDocument();
  });

  it("explains that both received and cancelled orders land here", async () => {
    renderHistory();

    const description = await screen.findByText(history.states.empty.received.description);

    expect(description).toHaveTextContent(/отримані/);
    expect(description).toHaveTextContent(/скасовані/);
  });

  it("brings the summary cards back once the history holds orders", async () => {
    summary = { ...emptySummary(), completedOrdersCount: 2, receivedOrdersCount: 2 };
    renderHistory();

    expect(await screen.findAllByText(history.summary.completed.label)).not.toHaveLength(0);
  });

  it("explains the whole history on the cancelled tab once nothing was ever ordered", async () => {
    renderHistory("?tab=cancelled");

    expect(await screen.findByText(history.states.empty.received.title)).toBeInTheDocument();
    expect(screen.queryByText(history.states.empty.cancelled.title)).not.toBeInTheDocument();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });
});

describe("DeliveryHistory empty tab", () => {
  it("names only the tab when the other tab holds orders", async () => {
    summary = { ...emptySummary(), cancelledOrdersCount: 1 };
    renderHistory();

    expect(await screen.findByText(history.states.empty.receivedTab.title)).toBeInTheDocument();
    expect(screen.queryByText(history.states.empty.received.title)).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: history.tabs.cancelled })).toBeInTheDocument();
  });

  it("keeps the cancelled tab copy when the received tab holds orders", async () => {
    summary = { ...emptySummary(), receivedOrdersCount: 2 };
    renderHistory("?tab=cancelled");

    expect(await screen.findByText(history.states.empty.cancelled.title)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: history.states.empty.received.cta }),
    ).not.toBeInTheDocument();
  });
});

describe("DeliveryHistory summary failure", () => {
  it("shows one summary error and never a first-use empty or zero cards", async () => {
    failingPaths = [HISTORY_PATHS.summary];
    renderHistory();

    expect(await screen.findByText(messages.common.summaryError.title)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.summaryError.title)).toHaveLength(1);
    expect(await screen.findByText(history.states.empty.receivedTab.title)).toBeInTheDocument();
    expect(screen.queryByText(history.states.empty.received.title)).not.toBeInTheDocument();
    expect(screen.queryByText(history.summary.completed.label)).not.toBeInTheDocument();
    expect(screen.queryByText(history.latestReceipt.title)).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: history.tabs.cancelled })).toBeInTheDocument();
  });

  it("puts one retry on a failed list and summary that refetches both", async () => {
    failingPaths = [HISTORY_PATHS.list, HISTORY_PATHS.summary];
    const { queryClient } = renderHistory();

    expect(await screen.findByText(history.states.error.title)).toBeInTheDocument();
    await waitFor(() =>
      expect(queryClient.getQueryState(deliveryKeys.history.summary)?.status).toBe("error"),
    );
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
    const retry = screen.getByRole("button", { name: history.states.error.retry });
    const listRequestsBefore = historyRequests().length;
    const summaryRequestsBefore = requestsTo(HISTORY_PATHS.summary).length;

    failingPaths = [];
    summary = historyWithOrders();
    await userEvent.click(retry);

    expect(await screen.findAllByText(history.summary.completed.label)).not.toHaveLength(0);
    expect(await screen.findByText(history.states.empty.receivedTab.title)).toBeInTheDocument();
    expect(screen.queryByText(history.states.error.title)).not.toBeInTheDocument();
    expect(historyRequests()).toHaveLength(listRequestsBefore + 1);
    expect(requestsTo(HISTORY_PATHS.summary)).toHaveLength(summaryRequestsBefore + 1);
  });
});

describe("DeliveryHistory summary refetch failure", () => {
  it("keeps the last metrics with one refresh notice and retries only the summary", async () => {
    summary = { ...emptySummary(), receivedBooksCount: 9, receivedOrdersCount: 7 };
    const { queryClient } = renderHistory();
    expect((await screen.findAllByText(/У 7 замовленнях/)).length).toBeGreaterThan(0);

    failingPaths = [HISTORY_PATHS.summary];
    await act(() => queryClient.invalidateQueries({ queryKey: deliveryKeys.history.summary }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(screen.getAllByText(/У 7 замовленнях/).length).toBeGreaterThan(0);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();

    const listRequestsBefore = historyRequests().length;
    const summaryRequestsBefore = requestsTo(HISTORY_PATHS.summary).length;
    failingPaths = [];
    summary = { ...emptySummary(), receivedBooksCount: 9, receivedOrdersCount: 8 };
    await userEvent.click(screen.getByRole("button", { name: messages.common.retry }));

    expect((await screen.findAllByText(/У 8 замовленнях/)).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(screen.queryByText(messages.common.refetchError)).not.toBeInTheDocument(),
    );
    expect(requestsTo(HISTORY_PATHS.summary)).toHaveLength(summaryRequestsBefore + 1);
    expect(historyRequests()).toHaveLength(listRequestsBefore);
  });
});

describe("DeliveryHistory tabs", () => {
  it("switches the list from received to cancelled orders", async () => {
    summary = { ...emptySummary(), cancelledOrdersCount: 1, receivedOrdersCount: 2 };
    renderHistory();

    const cancelled = await screen.findByRole("tab", { name: history.tabs.cancelled });
    await userEvent.click(cancelled);

    await waitFor(() => expect(cancelled).toHaveAttribute("aria-selected", "true"));
    await waitFor(() =>
      expect(historyRequests().at(-1)?.searchParams.get("tab")).toBe("cancelled"),
    );
  });
});

describe("DeliveryHistory no results", () => {
  beforeEach(() => {
    summary = historyWithOrders();
  });

  it("clears the search together with the filters from the no-results action", async () => {
    renderHistory("?tab=cancelled&q=dune&store=Yakaboo&sort=oldest_orders");

    const panel = await screen.findByRole("tabpanel");
    await userEvent.click(
      await within(panel).findByRole("button", { name: clearAllCriteriaLabel }),
    );

    await waitFor(() => expect(historyRequests().at(-1)?.searchParams.has("store")).toBe(false));
    expect(historyRequests().at(-1)?.searchParams.has("search")).toBe(false);
  });

  it("keeps the sort and the tab when the no-results action clears everything", async () => {
    renderHistory("?tab=cancelled&q=dune&store=Yakaboo&sort=oldest_orders");

    const panel = await screen.findByRole("tabpanel");
    await userEvent.click(
      await within(panel).findByRole("button", { name: clearAllCriteriaLabel }),
    );

    await waitFor(() => expect(historyRequests().at(-1)?.searchParams.has("store")).toBe(false));
    expect(historyRequests().at(-1)?.searchParams.get("sort")).toBe("oldest_orders");
    expect(historyRequests().at(-1)?.searchParams.get("tab")).toBe("cancelled");
  });

  it("offers only to clear the search when the search alone finds nothing", async () => {
    renderHistory("?q=dune");

    const panel = await screen.findByRole("tabpanel");
    const clearSearch = await within(panel).findByRole("button", { name: clearSearchLabel });

    expect(clearSearch).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: clearAllLabel })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: clearAllCriteriaLabel })).not.toBeInTheDocument();
  });

  it("clears only the search from the search-only no-results action", async () => {
    renderHistory("?q=dune&sort=oldest_orders");

    const panel = await screen.findByRole("tabpanel");
    await userEvent.click(await within(panel).findByRole("button", { name: clearSearchLabel }));

    await waitFor(() => expect(historyRequests().at(-1)?.searchParams.has("search")).toBe(false));
    expect(historyRequests().at(-1)?.searchParams.get("sort")).toBe("oldest_orders");
  });
});
