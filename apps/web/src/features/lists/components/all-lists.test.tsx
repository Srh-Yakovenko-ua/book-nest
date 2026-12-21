import type { ListsSummaryView } from "@app/shared";
import type { OnUrlUpdateFunction, UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import {
  mockIntersectionObserver,
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from "@/test-utils";

import { listKeys } from "../api/list-keys";
import { makeCustomListCard } from "../model/lists.fixtures";
import { AllLists } from "./all-lists";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

mockIntersectionObserver();

const { refetchError, summaryError } = messages.common;
const catalog = messages.lists.catalog;
const filters = messages.common.filters;
const searchLabel = messages.lists.catalog.search.label;

const LIST_NAME = "Осіннє читання";

const LARGEST_LIST_FACT = "Найбільший список — 12 книг";

const SUMMARY: ListsSummaryView = {
  averageBooksPerList: 4,
  emptyListCount: 2,
  largestListBookCount: 12,
  listsWithBooksCount: 3,
  maxListsPerBook: 3,
  multiListBookCount: 5,
  noDescriptionListCount: 1,
  staleListCount: 0,
  totalListCount: 5,
  totalMembershipCount: 20,
  uniqueBookCount: 15,
};

const requestedPaths: string[] = [];

afterEach(() => {
  vi.unstubAllGlobals();
  requestedPaths.length = 0;
});

describe("AllLists summary", () => {
  it("shows the summary error card but keeps the lists when the summary fails", async () => {
    stubListsApi([500]);

    renderAllLists();

    expect(await screen.findByRole("link", { name: LIST_NAME })).toBeInTheDocument();
    expect(await screen.findByRole("alert")).toHaveTextContent(summaryError.title);
    expect(screen.getAllByText(summaryError.title)).toHaveLength(1);
    expect(screen.getByRole("button", { name: summaryError.retry })).toBeInTheDocument();
    expect(screen.queryByText(LARGEST_LIST_FACT)).not.toBeInTheDocument();
    expect(screen.queryByText(catalog.attention.allClear)).not.toBeInTheDocument();
  });

  it("loads the summary again and shows its numbers when retry is clicked", async () => {
    stubListsApi([500, 200]);
    renderAllLists();

    await userEvent.click(await screen.findByRole("button", { name: summaryError.retry }));

    expect(await screen.findByText(LARGEST_LIST_FACT)).toBeInTheDocument();
    expect(summaryRequests()).toHaveLength(2);
    expect(screen.queryByText(summaryError.title)).not.toBeInTheDocument();
  });

  it("keeps the loaded summary numbers when a summary refetch fails", async () => {
    stubListsApi([200, 500]);
    const { queryClient } = renderAllLists();
    expect(await screen.findByText(LARGEST_LIST_FACT)).toBeInTheDocument();

    await act(() => queryClient.refetchQueries({ queryKey: listKeys.summary }));

    expect(summaryRequests()).toHaveLength(2);
    expect(screen.getByText(LARGEST_LIST_FACT)).toBeInTheDocument();
    expect(await screen.findAllByText(refetchError)).toHaveLength(1);
    expect(screen.queryByText(summaryError.title)).not.toBeInTheDocument();
  });

  it("shows one collection error that retries both the lists and the summary", async () => {
    stubListsApi([500, 200], [500, 200]);
    renderAllLists();

    await screen.findByText(catalog.error.title);
    await waitFor(() => expect(document.querySelector('[data-slot="skeleton"]')).toBeNull());
    expect(screen.queryByText(summaryError.title)).not.toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);

    await userEvent.click(screen.getByRole("button", { name: catalog.error.retry }));

    expect(await screen.findByRole("link", { name: LIST_NAME })).toBeInTheDocument();
    expect(summaryRequests()).toHaveLength(2);
    expect(requestedPaths.filter((path) => path === "/api/lists")).toHaveLength(2);
  });
});

describe("AllLists attention badge", () => {
  const { overviewPanel } = catalog;
  const twoReasonsOnOneList = { ...SUMMARY, emptyListCount: 1, noDescriptionListCount: 1 };

  async function openOverviewPanel() {
    vi.stubGlobal("matchMedia", () => ({
      addEventListener: vi.fn(),
      matches: false,
      removeEventListener: vi.fn(),
    }));
    renderAllLists();
    await screen.findByText(LARGEST_LIST_FACT);
    await userEvent.click(screen.getByRole("button", { name: overviewPanel.trigger }));
  }

  function attentionTab(count: number) {
    return screen.findByRole("radio", {
      name: new RegExp(`^${overviewPanel.tabs.attention}\\s*${count}$`),
    });
  }

  it("counts a list with two reasons once", async () => {
    stubListsApi([200], [], { ...twoReasonsOnOneList, attentionTotal: 1 });

    await openOverviewPanel();

    expect(await attentionTab(1)).toBeInTheDocument();
  });

  it("adds the reasons up when the server sends no attention total", async () => {
    stubListsApi([200], [], twoReasonsOnOneList);

    await openOverviewPanel();

    expect(await attentionTab(2)).toBeInTheDocument();
  });
});

describe("AllLists toolbar", () => {
  it("names the search field after the lists it searches", async () => {
    stubListsApi([200]);
    renderAllLists();

    expect(await screen.findByRole("textbox", { name: searchLabel })).toBeInTheDocument();
  });

  it("clears the search and filters in one update and keeps the sort and view", async () => {
    stubListsApi([200]);
    const urlUpdates: UrlUpdateEvent[] = [];
    renderAllLists({
      onUrlUpdate: (event) => {
        urlUpdates.push(event);
      },
      searchParams: "?fill=empty&q=осінь&sort=title_asc&view=list",
    });

    const activeFilters = await screen.findByRole("group", { name: filters.activeLabel });
    await userEvent.click(within(activeFilters).getByRole("button", { name: filters.clearAll }));

    expect(urlUpdates.map((event) => Object.fromEntries(event.searchParams))).toEqual([
      { sort: "title_asc", view: "list" },
    ]);
    expect(screen.getByRole("textbox", { name: searchLabel })).toHaveValue("");
  });
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function renderAllLists(
  options: { onUrlUpdate?: OnUrlUpdateFunction; searchParams?: string } = {},
) {
  return renderWithProviders(
    <NuqsTestingAdapter
      hasMemory
      onUrlUpdate={options.onUrlUpdate}
      searchParams={options.searchParams}
    >
      <AllLists />
    </NuqsTestingAdapter>,
  );
}

function stubListsApi(
  summaryStatuses: number[],
  listsStatuses: number[] = [],
  summary: ListsSummaryView = SUMMARY,
) {
  const pendingStatuses = [...summaryStatuses];
  const pendingListsStatuses = [...listsStatuses];

  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      const path = new URL(url, "http://localhost").pathname;
      requestedPaths.push(path);

      if (path === "/api/lists/summary") {
        const status = pendingStatuses.shift() ?? 200;
        return Promise.resolve(status === 200 ? jsonResponse(summary) : jsonResponse({}, status));
      }
      if (path === "/api/lists") {
        const status = pendingListsStatuses.shift() ?? 200;
        if (status !== 200) return Promise.resolve(jsonResponse({}, status));
        return Promise.resolve(
          jsonResponse({
            items: [makeCustomListCard({ name: LIST_NAME })],
            page: 1,
            pagesCount: 1,
            pageSize: 20,
            totalCount: 1,
          }),
        );
      }
      return Promise.reject(new Error(`unexpected fetch: ${url}`));
    }),
  );
}

function summaryRequests(): string[] {
  return requestedPaths.filter((path) => path === "/api/lists/summary");
}
