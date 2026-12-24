import type { BulkActionItemResult } from "@app/shared";

import "@testing-library/jest-dom/vitest";
import { BulkOwnershipStatusInputSchema, BulkStatusPreviewInputSchema } from "@app/shared";
import { createTranslator } from "next-intl";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { makeBookView } from "./book-details.fixtures";
import { UnsetOwnershipDialog } from "./unset-ownership-dialog";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const DUNE_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const SOLARIS_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";
const PREVIEW_PATH = "/api/books/bulk/status-preview";
const WRITE_PATH = "/api/books/bulk/ownership-status";

const copy = createTranslator({ locale: "uk", messages, namespace: "books.unsetOwnership" });

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let pages: { items: unknown[]; totalCount: number }[];
let writtenItem: (bookId: string) => BulkActionItemResult;

async function assignOwned() {
  await userEvent.click(
    screen.getByRole("radio", { name: messages.books.ownershipStatus.options.owned }),
  );
  const submit = screen.getByRole("button", { name: copy("submit") });
  await waitFor(() => expect(submit).toBeEnabled());
  await userEvent.click(submit);
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function pageBody(pageNumber: number) {
  const page = pages[pageNumber - 1] ?? { items: [], totalCount: 0 };
  return {
    items: page.items,
    page: pageNumber,
    pagesCount: pages.length,
    pageSize: 24,
    totalCount: page.totalCount,
  };
}

function sentBodies(pathname: string): unknown[] {
  return fetchMock.mock.calls.flatMap(([input, init]) =>
    new URL(String(input), "http://localhost").pathname === pathname
      ? [JSON.parse(String(init?.body))]
      : [],
  );
}

function skippedItem(bookId: string): BulkActionItemResult {
  return {
    bookId,
    detailCode: "source_changed",
    outcome: "skipped",
    reasonCode: "not_eligible",
  };
}

beforeEach(() => {
  writtenItem = (bookId) => ({ bookId, outcome: "succeeded" });
  pages = [
    {
      items: [
        makeBookView({ id: DUNE_ID, ownershipStatus: "none", title: "Дюна" }),
        makeBookView({ id: SOLARIS_ID, ownershipStatus: "none", title: "Соляріс" }),
      ],
      totalCount: 2,
    },
  ];
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    const method = (init?.method ?? "GET").toUpperCase();
    if (url.pathname === "/api/books" && method === "GET") {
      return Promise.resolve(
        jsonResponse(pageBody(Number(url.searchParams.get("pageNumber") ?? 1))),
      );
    }
    if (url.pathname === PREVIEW_PATH) {
      const { bookIds } = BulkStatusPreviewInputSchema.parse(JSON.parse(String(init?.body)));
      const items = bookIds.map((bookId) => ({ bookId, impacts: [], status: "ready" }));
      return Promise.resolve(jsonResponse({ items }));
    }
    if (url.pathname === WRITE_PATH) {
      const { bookIds } = BulkOwnershipStatusInputSchema.parse(JSON.parse(String(init?.body)));
      const items = bookIds.map((bookId) => writtenItem(bookId));
      const affected = items.filter(({ outcome }) => outcome === "succeeded").length;
      return Promise.resolve(jsonResponse({ affected, items }));
    }
    return Promise.reject(new Error(`unexpected ${method} ${url.pathname}`));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("UnsetOwnershipDialog", () => {
  it("lists only the books whose ownership status is unset", async () => {
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={vi.fn()} open />);

    expect(await screen.findByText("Дюна")).toBeInTheDocument();

    const listRequest = fetchMock.mock.calls.find(([input]) =>
      String(input).includes("/api/books?"),
    );
    expect(String(listRequest?.[0])).toContain("owner=none");
  });

  it("adds only the shown books without loading further pages", async () => {
    pages = [
      {
        items: [makeBookView({ id: DUNE_ID, ownershipStatus: "none", title: "Дюна" })],
        totalCount: 2,
      },
      {
        items: [makeBookView({ id: SOLARIS_ID, ownershipStatus: "none", title: "Соляріс" })],
        totalCount: 2,
      },
    ];
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={vi.fn()} open />);
    await screen.findByText("Дюна");

    await userEvent.click(
      screen.getByRole("button", { name: copy("selectAllShown", { count: 1 }) }),
    );

    expect(await screen.findByText(copy("selected", { count: 1 }))).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes("pageNumber=2"))).toBe(
      false,
    );
  });

  it("asks for a status before it lets the reader submit", async () => {
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={vi.fn()} open />);
    await screen.findByText("Дюна");
    await userEvent.click(
      screen.getByRole("button", { name: copy("selectAllShown", { count: 2 }) }),
    );

    for (const status of screen.getAllByRole("radio")) expect(status).not.toBeChecked();
    expect(screen.getByRole("button", { name: copy("submit") })).toBeDisabled();
    expect(sentBodies(PREVIEW_PATH)).toEqual([]);
  });

  it.each([
    ["one book", [{ id: DUNE_ID, name: /^Дюна/ }]],
    [
      "several books",
      [
        { id: DUNE_ID, name: /^Дюна/ },
        { id: SOLARIS_ID, name: /^Соляріс/ },
      ],
    ],
  ])("sends %s through the bulk write and closes", async (_label, books) => {
    const onOpenChange = vi.fn();
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={onOpenChange} open />);
    await screen.findByText("Дюна");
    for (const { name } of books) await userEvent.click(screen.getByRole("checkbox", { name }));

    await assignOwned();

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(sentBodies(WRITE_PATH)).toEqual([
      { bookIds: books.map(({ id }) => id), expectedSource: "none", ownershipStatus: "owned" },
    ]);
  });

  it("keeps a skipped book chosen and claims no success when nothing changed", async () => {
    writtenItem = skippedItem;
    const onOpenChange = vi.fn();
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={onOpenChange} open />);
    await screen.findByText("Дюна");
    await userEvent.click(screen.getByRole("checkbox", { name: /^Дюна/ }));

    await assignOwned();

    const review = await screen.findByRole("button", {
      name: messages.common.bulkSelection.result.review,
    });
    expect(screen.getByText(copy("selected", { count: 1 }))).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    await userEvent.click(review);
    expect(
      await screen.findByText(messages.books.library.bulk.reasons.source_changed),
    ).toBeInTheDocument();
  });

  it("drops the changed book from the choice and keeps the skipped one", async () => {
    writtenItem = (bookId) =>
      bookId === DUNE_ID ? { bookId, outcome: "succeeded" } : skippedItem(bookId);
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={vi.fn()} open />);
    await screen.findByText("Дюна");
    await userEvent.click(
      screen.getByRole("button", { name: copy("selectAllShown", { count: 2 }) }),
    );

    await assignOwned();

    expect(await screen.findByText(copy("selected", { count: 1 }))).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /^Соляріс/ })).toBeChecked();
    expect(screen.queryByRole("checkbox", { name: /^Дюна/ })).not.toBeInTheDocument();
  });

  it("offers no status that the bulk endpoint rejects", async () => {
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={vi.fn()} open />);
    await screen.findByText("Дюна");

    const statusGroup = screen.getByRole("radiogroup", { name: "Який статус призначити?" });
    expect(within(statusGroup).queryByRole("radio", { name: "Позичена у когось" })).toBeNull();
    expect(within(statusGroup).queryByRole("radio", { name: "Видана комусь" })).toBeNull();
    expect(within(statusGroup).queryByRole("radio", { name: "Не вказано" })).toBeNull();
    expect(within(statusGroup).queryByRole("radio", { name: "У дорозі" })).toBeNull();
  });

  it("does not claim every book has a status before the search has answered", async () => {
    const unsetOwnership = messages.books.unsetOwnership;
    pages = [];
    const stubbedFetch = fetchMock.getMockImplementation();
    let answerSearch: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation((input, init) => {
      if (String(input).includes("q=zzz")) {
        return new Promise<Response>((resolve) => {
          answerSearch = resolve;
        });
      }
      return stubbedFetch?.(input, init) ?? Promise.reject(new Error("no stubbed fetch"));
    });
    renderWithProviders(<UnsetOwnershipDialog onOpenChange={vi.fn()} open />);
    await screen.findByText(unsetOwnership.empty);

    await userEvent.type(screen.getByLabelText(unsetOwnership.search), "zzz");
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes("q=zzz"))).toBe(true),
    );

    expect(screen.queryByText(unsetOwnership.empty)).not.toBeInTheDocument();
    expect(screen.getByText(messages.books.singlePicker.loading)).toBeInTheDocument();

    answerSearch(jsonResponse(pageBody(1)));
    expect(await screen.findByText(messages.books.singlePicker.noMatch)).toBeInTheDocument();
  });
});
