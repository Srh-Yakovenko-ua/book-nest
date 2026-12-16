import "@testing-library/jest-dom/vitest";

import type { BookOrderHistorySummaryView } from "@app/shared";
import type { ReactNode } from "react";

import { defaultUserProfileSettings } from "@app/shared";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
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
const clearSearchLabel = messages.common.collection.search.clear;
const fetchMock = vi.fn();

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
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/delivery/books/history");
}

function jsonResponse(body: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status: 200,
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

beforeEach(() => {
  summary = emptySummary();
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const { pathname } = new URL(String(input), "http://localhost");
    if (pathname === "/api/profile/settings") return jsonResponse(defaultUserProfileSettings);
    if (pathname === "/api/delivery/books/history/summary") return jsonResponse(summary);
    if (pathname === "/api/delivery/books/history/outcome") {
      return jsonResponse({ seriesInsights: [], unreadReceived: null });
    }
    if (pathname === "/api/delivery/books/history/facets") {
      return jsonResponse({ services: [], stores: [] });
    }
    if (pathname === "/api/delivery/books/history") {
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
  it("clears the search together with the filters from the no-results action", async () => {
    renderHistory("?tab=cancelled&q=dune&store=Yakaboo&sort=oldest_orders");

    const panel = await screen.findByRole("tabpanel");
    await userEvent.click(await within(panel).findByRole("button", { name: clearAllLabel }));

    await waitFor(() => expect(historyRequests().at(-1)?.searchParams.has("store")).toBe(false));
    expect(historyRequests().at(-1)?.searchParams.has("search")).toBe(false);
  });

  it("keeps the sort and the tab when the no-results action clears everything", async () => {
    renderHistory("?tab=cancelled&q=dune&store=Yakaboo&sort=oldest_orders");

    const panel = await screen.findByRole("tabpanel");
    await userEvent.click(await within(panel).findByRole("button", { name: clearAllLabel }));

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
  });

  it("clears only the search from the search-only no-results action", async () => {
    renderHistory("?q=dune&sort=oldest_orders");

    const panel = await screen.findByRole("tabpanel");
    await userEvent.click(await within(panel).findByRole("button", { name: clearSearchLabel }));

    await waitFor(() => expect(historyRequests().at(-1)?.searchParams.has("search")).toBe(false));
    expect(historyRequests().at(-1)?.searchParams.get("sort")).toBe("oldest_orders");
  });
});
