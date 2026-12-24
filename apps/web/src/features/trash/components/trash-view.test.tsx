import type {
  BookRestoreReceipt,
  BulkRestoreItemResult,
  BulkRestorePreviewItem,
  Nullable,
  TrashEntityType,
  TrashItemView,
  TrashParentLocator,
  TrashSummaryView,
} from "@app/shared";

import { BulkRestoreInputSchema, BulkRestorePreviewInputSchema } from "@app/shared";
import { createTranslator } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Toaster } from "@/components/ui/sonner";
import { clearRecoveryFeedback } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { TrashView } from "./trash-view";

const copy = messages.trash;
const retentionPrefix = copy.retention.slice(0, copy.retention.indexOf("{"));

type TrashServer = {
  bulkRestoreStatus: (receipt: BookRestoreReceipt) => BulkRestoreItemResult;
  failNextLists: number;
  holdLists: boolean;
  items: TrashItemView[];
  previewStatus: (receipt: BookRestoreReceipt) => BulkRestorePreviewItem;
  restore: (id: string) => Promise<Response>;
  summaryFails: boolean;
};

const server: TrashServer = {
  bulkRestoreStatus: restoredStatus,
  failNextLists: 0,
  holdLists: false,
  items: [],
  previewStatus: readyStatus,
  restore: restoreAndRemove,
  summaryFails: false,
};

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function trashItem(
  entityType: TrashEntityType,
  id: string,
  title: string,
  parent: Nullable<TrashParentLocator> = null,
): TrashItemView {
  return {
    context: null,
    deletedAt: "2026-12-10T09:00:00.000Z",
    entityType,
    id,
    parent,
    purgeAt: "2027-01-09T09:00:00.000Z",
    title,
  };
}

const DUNE: TrashParentLocator = { id: "book-dune", type: "book" };

const fixtures = {
  note: trashItem("note", "note-1", "Margin note on Paul", DUNE),
  quote: trashItem("quote", "quote-1", "Fear is the mind-killer", DUNE),
  timeline: trashItem("timeline", "timeline-1", "Arrakis timeline"),
};

const bulkCopy = createTranslator({ locale: "uk", messages, namespace: "trash.bulkRestore" });
const modeCopy = createTranslator({
  locale: "uk",
  messages,
  namespace: "common.bulkSelection.mode",
});

function bookId(index: number): string {
  return `aaaaaaaa-aaaa-4aaa-8aaa-${String(index).padStart(12, "0")}`;
}

function bulkRestoreReply(init: RequestInit | undefined): Promise<Response> {
  const { receipts } = BulkRestoreInputSchema.parse(JSON.parse(String(init?.body)));
  const items = receipts.map((receipt) => server.bulkRestoreStatus(receipt));
  const restoredIds = new Set(
    items.flatMap((item) => (item.status === "restored" ? [item.bookId] : [])),
  );
  server.items = server.items.filter(({ id }) => !restoredIds.has(id));
  return Promise.resolve(jsonResponse({ affected: restoredIds.size, items }));
}

function errorResponse(status: number, code?: string): Response {
  return jsonResponse({ code, message: "restore failed" }, status);
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function lastListQuery(): { entityType: Nullable<string>; pageNumber: Nullable<string> } {
  const last = requestedUrls()
    .filter(({ url }) => url.pathname === "/api/trash")
    .at(-1);
  return {
    entityType: last?.url.searchParams.get("entityType") ?? null,
    pageNumber: last?.url.searchParams.get("pageNumber") ?? null,
  };
}

function listReply(url: URL): Promise<Response> {
  if (server.holdLists) return new Promise<Response>(() => undefined);
  if (server.failNextLists > 0) {
    server.failNextLists -= 1;
    return Promise.resolve(errorResponse(500));
  }
  const type = url.searchParams.get("entityType");
  const page = Number(url.searchParams.get("pageNumber") ?? "1");
  const pageSize = Number(url.searchParams.get("pageSize") ?? "20");
  const matching = server.items.filter((item) => type === null || item.entityType === type);
  return Promise.resolve(
    jsonResponse({
      items: matching.slice((page - 1) * pageSize, page * pageSize),
      page,
      pagesCount: Math.ceil(matching.length / pageSize),
      pageSize,
      totalCount: matching.length,
    }),
  );
}

function numberedBooks(count: number): TrashItemView[] {
  return Array.from({ length: count }, (_, index) =>
    trashItem("book", bookId(index + 1), numberedTitle(index + 1)),
  );
}

function numberedTimelines(count: number): TrashItemView[] {
  return Array.from({ length: count }, (_, index) => {
    const number = String(index + 1).padStart(2, "0");
    return trashItem("timeline", `timeline-${number}`, `Timeline ${number}`);
  });
}

function numberedTitle(index: number): string {
  return `Book ${String(index).padStart(2, "0")}`;
}

async function openRestoreDialog() {
  await userEvent.click(screen.getByRole("button", { name: bulkCopy("title") }));
  return screen.findByRole("dialog", { name: bulkCopy("title") });
}

async function pickBook(title: string) {
  await userEvent.click(await screen.findByRole("checkbox", { name: `Вибрати книгу: ${title}` }));
}

function previewReply(init: RequestInit | undefined): Promise<Response> {
  const { receipts } = BulkRestorePreviewInputSchema.parse(JSON.parse(String(init?.body)));
  return Promise.resolve(
    jsonResponse({ items: receipts.map((receipt) => server.previewStatus(receipt)) }),
  );
}

function readyStatus({ bookId: id }: BookRestoreReceipt): BulkRestorePreviewItem {
  return { bookId: id, status: "ready", title: titleOf(id) };
}

function requestedUrls(): { method: string; url: URL }[] {
  return fetchMock.mock.calls.map(([input, init]) => ({
    method: init?.method ?? "GET",
    url: new URL(String(input), "http://localhost"),
  }));
}

function restoreAndRemove(id: string): Promise<Response> {
  server.items = server.items.filter((item) => item.id !== id);
  return Promise.resolve(new Response(null, { status: 204 }));
}

function restoredStatus({ bookId: id }: BookRestoreReceipt): BulkRestoreItemResult {
  return { bookId: id, status: "restored" };
}

function restoreLabel(name: string): string {
  return copy.restoreItem.replace("{name}", name);
}

function restoreRequestCount(): number {
  return requestedUrls().filter(({ method }) => method === "POST").length;
}

function restoringLabel(name: string): string {
  return copy.restoringItem.replace("{name}", name);
}

function sentReceipts(pathname: string): unknown[] {
  return fetchMock.mock.calls.flatMap(([input, init]) =>
    new URL(String(input), "http://localhost").pathname === pathname
      ? [JSON.parse(String(init?.body))]
      : [],
  );
}

function showTrash(search = "") {
  renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={search}>
      <TrashView />
      <Toaster closeButton />
    </NuqsTestingAdapter>,
  );
}

function summaryReply(): Promise<Response> {
  if (server.summaryFails) return Promise.resolve(errorResponse(500));
  const countsByType: Record<TrashEntityType, number> = {
    book: 0,
    book_list: 0,
    character: 0,
    note: 0,
    quote: 0,
    series: 0,
    timeline: 0,
  };
  for (const item of server.items) countsByType[item.entityType] += 1;
  const summary: TrashSummaryView = {
    countsByType,
    retentionDays: 30,
    totalCount: server.items.length,
  };
  return Promise.resolve(jsonResponse(summary));
}

function titleOf(id: string): string {
  return server.items.find((item) => item.id === id)?.title ?? "Restored elsewhere";
}

beforeEach(() => {
  server.bulkRestoreStatus = restoredStatus;
  server.previewStatus = readyStatus;
  server.failNextLists = 0;
  server.holdLists = false;
  server.items = [];
  server.restore = restoreAndRemove;
  server.summaryFails = false;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/bulk/restore-preview") return previewReply(init);
    if (url.pathname === "/api/books/bulk/restore") return bulkRestoreReply(init);
    if (init?.method === "POST" && url.pathname.endsWith("/restore")) {
      return server.restore(url.pathname.split("/").at(-2) ?? "");
    }
    if (url.pathname === "/api/trash/summary") return summaryReply();
    if (url.pathname === "/api/trash") return listReply(url);
    return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("TrashView loading and empty states", () => {
  it("shows a skeleton and no zero count while the first page loads", async () => {
    server.items = [fixtures.timeline];
    server.holdLists = true;
    showTrash();

    expect(await screen.findByText(retentionPrefix, { exact: false })).toBeInTheDocument();
    expect(screen.getByText(messages.common.loading)).toBeInTheDocument();
    expect(screen.queryByText(/^0\s/)).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("shows the empty trash without a type filter for an empty unfiltered list", async () => {
    server.summaryFails = true;
    showTrash();

    expect(await screen.findByText(copy.empty.title)).toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  });

  it("shows the empty trash, not a filtered empty view, when the summary counts zero", async () => {
    showTrash("?type=note");

    expect(await screen.findByText(copy.empty.title)).toBeInTheDocument();
    expect(screen.queryByText(copy.filteredEmpty.title)).not.toBeInTheDocument();
  });

  it("keeps the chosen type when the filtered view is empty", async () => {
    server.items = [fixtures.timeline];
    showTrash("?type=note");

    expect(await screen.findByText(copy.filteredEmpty.title)).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveTextContent(
      copy.filter.trigger.replace("{type}", copy.typesPlural.note),
    );
    expect(screen.queryByText(copy.empty.title)).not.toBeInTheDocument();
  });

  it("clears the type filter from the filtered empty view", async () => {
    server.items = [fixtures.timeline];
    showTrash("?type=note");

    await userEvent.click(await screen.findByRole("button", { name: copy.filteredEmpty.showAll }));

    expect(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    ).toBeInTheDocument();
    expect(lastListQuery()).toEqual({ entityType: null, pageNumber: "1" });
  });
});

describe("TrashView load failures", () => {
  it("offers a retry when the first page fails to load", async () => {
    server.items = [fixtures.timeline];
    server.failNextLists = 1;
    showTrash();

    expect(await screen.findByRole("alert")).toHaveTextContent(copy.loadError.title);
    await userEvent.click(
      screen.getByRole("button", { name: messages.common.contentState.tryAgain }),
    );

    expect(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    ).toBeInTheDocument();
  });

  it("lists the rows without the retention line when the summary fails", async () => {
    server.items = [fixtures.timeline];
    server.summaryFails = true;
    showTrash();

    expect(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    ).toBeInTheDocument();
    expect(screen.queryByText(retentionPrefix, { exact: false })).not.toBeInTheDocument();
    expect(screen.queryByText(copy.loadError.title)).not.toBeInTheDocument();
  });

  it("keeps the rows under a banner when a refresh fails", async () => {
    server.items = [fixtures.note, fixtures.timeline];
    showTrash();
    const restore = await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") });
    server.failNextLists = 5;

    await userEvent.click(restore);

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: restoreLabel("Margin note on Paul") }),
    ).toBeInTheDocument();
  });
});

describe("TrashView restore", () => {
  it("marks only the clicked row as pending", async () => {
    server.items = [fixtures.note, fixtures.timeline];
    server.restore = () => new Promise<Response>(() => undefined);
    showTrash();

    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );

    const pending = screen.getByRole("button", { name: restoringLabel("Arrakis timeline") });
    expect(pending).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByRole("button", { name: restoreLabel("Margin note on Paul") }),
    ).not.toHaveAttribute("aria-busy");
  });

  it("sends one request for a double click", async () => {
    server.items = [fixtures.timeline];
    server.restore = () => new Promise<Response>(() => undefined);
    showTrash();

    await userEvent.dblClick(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );

    await waitFor(() => expect(restoreRequestCount()).toBe(1));
  });

  it("announces a restored timeline by its name", async () => {
    server.items = [fixtures.timeline];
    showTrash();

    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );

    expect(await screen.findByText(copy.feedback.restored.timeline)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: restoreLabel("Arrakis timeline") }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Arrakis timeline")).toBeInTheDocument();
  });

  it("stays silent about a restore that finishes after the user signed out", async () => {
    let finishRestore: (response: Response) => void = () => undefined;
    server.items = [fixtures.timeline];
    server.restore = () =>
      new Promise<Response>((resolve) => {
        finishRestore = resolve;
      });
    showTrash();
    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );
    await screen.findByRole("button", { name: restoringLabel("Arrakis timeline") });

    clearRecoveryFeedback();
    finishRestore(new Response(null, { status: 204 }));
    await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") });
    toast("Toast queue flushed");
    await screen.findByText("Toast queue flushed");

    expect(screen.queryByText(copy.feedback.restored.timeline)).not.toBeInTheDocument();
  });

  it.each([
    ["note", fixtures.note, copy.feedback.restored.note],
    ["quote", fixtures.quote, copy.feedback.restored.quote],
  ])("announces a restored %s without repeating its text", async (_type, item, title) => {
    const text = item.title ?? "";
    server.items = [item];
    showTrash();

    await userEvent.click(await screen.findByRole("button", { name: restoreLabel(text) }));

    expect(await screen.findByText(title)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(text)).not.toBeInTheDocument());
  });

  it("moves focus to the next Restore button after a restore", async () => {
    server.items = [fixtures.timeline, fixtures.note];
    showTrash();

    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );

    const next = screen.getByRole("button", { name: restoreLabel("Margin note on Paul") });
    await waitFor(() => expect(next).toHaveFocus());
  });

  it("moves focus to the heading when the last row is restored", async () => {
    server.items = [fixtures.timeline];
    showTrash();

    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1, name: copy.title })).toHaveFocus(),
    );
  });

  it("goes back to page 1 when a restore empties page 2", async () => {
    server.items = numberedTimelines(21);
    showTrash("?page=2");

    await userEvent.click(await screen.findByRole("button", { name: restoreLabel("Timeline 21") }));

    expect(
      await screen.findByRole("button", { name: restoreLabel("Timeline 01") }),
    ).toBeInTheDocument();
    expect(lastListQuery()).toEqual({ entityType: null, pageNumber: "1" });
  });

  it("starts from page 1 when the type changes", async () => {
    server.items = [...numberedTimelines(20), fixtures.quote];
    server.restore = () => Promise.resolve(errorResponse(409, "trash_restore_parent_inactive"));
    showTrash("?page=2");
    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Fear is the mind-killer") }),
    );

    await userEvent.click(
      await screen.findByRole("button", { name: copy.rowFailure.showParent.book }),
    );

    await waitFor(() => expect(lastListQuery()).toEqual({ entityType: "book", pageNumber: "1" }));
  });
});

describe("TrashView restore failures", () => {
  it.each([
    ["a name conflict", "trash_restore_name_conflict", copy.rowFailure.conflict.name],
    ["a newer deletion", "trash_restore_stale", copy.rowFailure.stale],
  ])("keeps the row with an inline message after %s", async (_label, code, message) => {
    server.items = [fixtures.timeline];
    server.restore = () => Promise.resolve(errorResponse(409, code));
    showTrash();

    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(
      screen.getByRole("button", { name: restoreLabel("Arrakis timeline") }),
    ).not.toHaveAttribute("aria-busy");
  });

  it("warns about an unknown outcome and unlocks the row", async () => {
    server.items = [fixtures.timeline];
    server.restore = () => Promise.resolve(errorResponse(500));
    showTrash();

    await userEvent.click(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    );

    expect(await screen.findByText(messages.common.outcome.unknownTitle)).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") }),
    ).not.toHaveAttribute("aria-busy");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("TrashView bulk restore", () => {
  async function enterMode() {
    await userEvent.click(await screen.findByRole("button", { name: modeCopy("enterBooksTrash") }));
  }

  it("offers checkboxes for books only and suspends the single restore buttons", async () => {
    server.items = [...numberedBooks(1), fixtures.timeline];
    showTrash();
    await enterMode();

    expect(screen.getAllByRole("checkbox", { name: /^Вибрати книгу/ })).toHaveLength(1);
    expect(screen.getByText(modeCopy("booksOnly"))).toBeInTheDocument();
    for (const title of ["Book 01", "Arrakis timeline"]) {
      expect(
        screen.getByRole("button", { name: restoreLabel(title) }).closest("[inert]"),
      ).not.toBeNull();
    }
  });

  it("hides the mode toggle for a type that has no bulk restore", async () => {
    server.items = [...numberedBooks(1), fixtures.timeline];
    showTrash("?type=timeline");
    await screen.findByRole("button", { name: restoreLabel("Arrakis timeline") });

    expect(
      screen.queryByRole("button", { name: modeCopy("enterBooksTrash") }),
    ).not.toBeInTheDocument();
  });

  it("keeps a selected book when the page changes and restores it by its receipt", async () => {
    server.items = numberedBooks(21);
    showTrash();
    await enterMode();
    await pickBook("Book 01");
    await userEvent.click(screen.getByRole("link", { name: copy.pagination.nextLabel }));
    await pickBook("Book 21");

    const dialog = await openRestoreDialog();
    await userEvent.click(within(dialog).getByRole("radio", { name: /^Усі вибрані/ }));
    const confirm = within(dialog).getByRole("button", { name: copy.restore });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);

    expect(await screen.findByText(bulkCopy("restored", { count: 2 }))).toBeInTheDocument();
    expect(sentReceipts("/api/books/bulk/restore")).toEqual([
      {
        receipts: [1, 21].map((index) => ({
          bookId: bookId(index),
          expectedDeletedAt: "2026-12-10T09:00:00.000Z",
        })),
      },
    ]);
  });

  it("sends only the ready books and leaves a changed record selected", async () => {
    server.items = numberedBooks(2);
    server.previewStatus = (receipt) =>
      receipt.bookId === bookId(2)
        ? { bookId: receipt.bookId, status: "stale_version", title: "Book 02" }
        : readyStatus(receipt);
    showTrash();
    await enterMode();
    await pickBook("Book 01");
    await pickBook("Book 02");

    const dialog = await openRestoreDialog();
    expect(await within(dialog).findByText(bulkCopy("stale"))).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: copy.restore }));

    expect(await screen.findByText(modeCopy("selectedBooks", { count: 1 }))).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Book 02$/ })).toBeChecked();
    expect(sentReceipts("/api/books/bulk/restore")).toEqual([
      { receipts: [expect.objectContaining({ bookId: bookId(1) })] },
    ]);
  });

  it("does not let the reader confirm when no book is ready", async () => {
    server.items = numberedBooks(1);
    server.previewStatus = ({ bookId: id }) => ({ bookId: id, status: "unavailable" });
    showTrash();
    await enterMode();
    await pickBook("Book 01");

    const dialog = await openRestoreDialog();

    expect(await within(dialog).findByText(bulkCopy("nothingReady"))).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: copy.restore })).toBeDisabled();
  });
});
