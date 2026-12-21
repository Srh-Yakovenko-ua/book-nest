import type { BulkActionResult } from "@app/shared";
import type { ReactNode } from "react";

import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { createTestQueryClient, waitFor } from "@/test-utils";

import { useLibraryBooks } from "../api/use-books";
import { makeBookDetailsView, makeBookView } from "../components/book-details.fixtures";
import { LIBRARY_PAGE_SIZE, libraryListParams } from "../model/library-query";
import { useLibrarySelectionStore } from "../model/selection-store";
import { useLibraryActions } from "./use-library-actions";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(() => "verification-toast"),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const OTHER_BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";
const THIRD_BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000003";
const BULK_FAVORITE_PATH = "/api/books/bulk/favorite";

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
const heldUpdates = new Map<string, Promise<void>>();

function bulkFavoriteRequests() {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes(BULK_FAVORITE_PATH));
}

function holdUpdateOf(bookId: string): () => void {
  let release: () => void = () => undefined;
  heldUpdates.set(
    bookId,
    new Promise<void>((resolve) => {
      release = () => resolve();
    }),
  );
  return () => release();
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

function providers() {
  const client = createTestQueryClient();
  return function Providers({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  };
}

function setup() {
  return renderHook(() => useLibraryActions(), { wrapper: providers() });
}

function updateRequestsFor(bookId: string) {
  return fetchMock.mock.calls.filter(
    ([url, init]) => String(url).includes(`/api/books/${bookId}`) && init?.method === "PATCH",
  );
}

beforeEach(() => {
  heldUpdates.clear();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes(BULK_FAVORITE_PATH)) {
      return Promise.resolve(jsonResponse({ affected: 2 }));
    }
    const bookId = [BOOK_ID, OTHER_BOOK_ID].find((id) => url.includes(`/api/books/${id}`));
    if (bookId !== undefined && init?.method === "PATCH") {
      return (heldUpdates.get(bookId) ?? Promise.resolve()).then(() =>
        jsonResponse(makeBookView({ id: bookId })),
      );
    }
    return Promise.reject(new Error(`unexpected ${init?.method ?? "GET"} ${url}`));
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useLibraryActions", () => {
  it("sends one favorite change when the same book is toggled twice before the first settles", async () => {
    const releaseUpdate = holdUpdateOf(BOOK_ID);
    const { result } = setup();

    act(() => {
      result.current.onToggleFavorite({ id: BOOK_ID, isFavorite: true });
      result.current.onToggleFavorite({ id: BOOK_ID, isFavorite: false });
    });
    await waitFor(() => expect(updateRequestsFor(BOOK_ID)).toHaveLength(1));
    releaseUpdate();

    await waitFor(() => expect(result.current.isBookPending(BOOK_ID)).toBe(false));
    expect(updateRequestsFor(BOOK_ID)).toHaveLength(1);
  });

  it("reports a book as pending while its favorite change is in flight and frees it once settled", async () => {
    const releaseUpdate = holdUpdateOf(BOOK_ID);
    const { result } = setup();

    act(() => result.current.onToggleFavorite({ id: BOOK_ID, isFavorite: true }));

    expect(result.current.isBookPending(BOOK_ID)).toBe(true);
    releaseUpdate();
    await waitFor(() => expect(result.current.isBookPending(BOOK_ID)).toBe(false));
  });

  it("sends no bulk favorite change when one of its books still has a favorite change in flight", async () => {
    const releaseUpdate = holdUpdateOf(BOOK_ID);
    const { result } = setup();
    act(() => result.current.onToggleFavorite({ id: BOOK_ID, isFavorite: true }));

    await act(() =>
      result.current
        .onSetFavorite({ bookIds: [BOOK_ID, OTHER_BOOK_ID], isFavorite: true })
        .catch(() => undefined),
    );

    expect(bulkFavoriteRequests()).toHaveLength(0);
    releaseUpdate();
    await waitFor(() => expect(result.current.isBookPending(BOOK_ID)).toBe(false));
  });

  it("keeps another book available while one book's favorite change is in flight", async () => {
    const releaseUpdate = holdUpdateOf(BOOK_ID);
    const { result } = setup();
    act(() => result.current.onToggleFavorite({ id: BOOK_ID, isFavorite: true }));

    act(() => result.current.onToggleFavorite({ id: OTHER_BOOK_ID, isFavorite: true }));

    await waitFor(() => expect(updateRequestsFor(OTHER_BOOK_ID)).toHaveLength(1));
    expect(result.current.isBookPending(BOOK_ID)).toBe(true);
    releaseUpdate();
    await waitFor(() => expect(result.current.isBookPending(BOOK_ID)).toBe(false));
  });

  it("announces an added favorite with the success toast when no handler is given", async () => {
    const { result } = setup();

    act(() => result.current.onToggleFavorite({ id: BOOK_ID, isFavorite: true }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(messages.books.library.toast.favoriteAdded),
    );
    expect(toast.success).toHaveBeenCalledOnce();
  });

  it("announces a removed favorite with the success toast when no handler is given", async () => {
    const { result } = setup();

    act(() => result.current.onToggleFavorite({ id: BOOK_ID, isFavorite: false }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(messages.books.library.toast.favoriteRemoved),
    );
    expect(toast.success).toHaveBeenCalledOnce();
  });
});

describe("useLibraryActions bulk results", () => {
  const bookIds = [BOOK_ID, OTHER_BOOK_ID, THIRD_BOOK_ID];
  const { bulkResult } = messages.books.library;

  let favoriteIds: ReadonlySet<string>;
  let listedIds: readonly string[];
  let respondToBulk: () => Promise<Response>;

  beforeEach(() => {
    favoriteIds = new Set();
    listedIds = bookIds;
    useLibrarySelectionStore.getState().selectAll(bookIds);
    fetchMock.mockImplementation((input) => {
      const { pathname } = new URL(String(input), "http://localhost");
      if (pathname === BULK_FAVORITE_PATH) return respondToBulk();
      if (pathname === "/api/books") return Promise.resolve(jsonResponse(libraryPage()));
      const readId = bookIds.find((id) => pathname === `/api/books/${id}`);
      if (readId !== undefined) {
        const isFavorite = favoriteIds.has(readId);
        return Promise.resolve(jsonResponse(makeBookDetailsView({ id: readId, isFavorite })));
      }
      return Promise.reject(new Error(`unexpected ${pathname}`));
    });
  });

  afterEach(() => useLibrarySelectionStore.getState().exitSelection());

  function answerWith(result: BulkActionResult) {
    respondToBulk = () => Promise.resolve(jsonResponse(result));
  }

  function libraryPage() {
    return {
      items: listedIds.map((id) => makeBookView({ id, isFavorite: favoriteIds.has(id) })),
      page: 1,
      pagesCount: 1,
      pageSize: LIBRARY_PAGE_SIZE,
      totalCount: listedIds.length,
    };
  }

  function bookReads() {
    return fetchMock.mock.calls.filter(([input]) => {
      const { pathname } = new URL(String(input), "http://localhost");
      return bookIds.some((id) => pathname === `/api/books/${id}`);
    });
  }

  function listReads() {
    return fetchMock.mock.calls.filter(
      ([input]) => new URL(String(input), "http://localhost").pathname === "/api/books",
    );
  }

  async function renderWithVisibleLibrary() {
    const { result } = renderHook(
      () => ({ actions: useLibraryActions(), books: useLibraryBooks(libraryListParams()) }),
      { wrapper: providers() },
    );
    await waitFor(() => expect(result.current.books.isSuccess).toBe(true));
    return result;
  }

  function selectedIds() {
    return [...useLibrarySelectionStore.getState().selectedIds];
  }

  it("sums up a partial result and keeps only the still valid book selected", async () => {
    answerWith({
      affected: 1,
      items: [
        { bookId: BOOK_ID, outcome: "succeeded" },
        { bookId: OTHER_BOOK_ID, outcome: "skipped", reasonCode: "unavailable" },
        { bookId: THIRD_BOOK_ID, outcome: "skipped", reasonCode: "already_set" },
      ],
    });
    const view = await renderWithVisibleLibrary();

    await act(() => view.current.actions.onSetFavorite({ bookIds, isFavorite: true }));

    expect(toast.warning).toHaveBeenCalledExactlyOnceWith(
      "Виконано: 1 із 3 · Пропущено: 2",
      expect.objectContaining({ action: undefined }),
    );
    expect(selectedIds()).toEqual([THIRD_BOOK_ID]);
  });

  it("keeps the count message and the selection when the server sends no items", async () => {
    answerWith({ affected: 1 });
    const view = await renderWithVisibleLibrary();

    await act(() => view.current.actions.onSetFavorite({ bookIds, isFavorite: true }));

    expect(toast.warning).toHaveBeenCalledExactlyOnceWith("Змінено 1 із 3");
    expect(selectedIds()).toEqual(bookIds);
  });

  it("names how many books stay unconfirmed when nothing could be checked", async () => {
    respondToBulk = () => Promise.reject(new TypeError("Failed to fetch"));
    const view = await renderWithVisibleLibrary();

    await act(() =>
      view.current.actions
        .onSetFavorite({ bookIds, isFavorite: true })
        .then(() => undefined)
        .catch(() => undefined),
    );

    expect(toast.error).toHaveBeenCalledExactlyOnceWith(
      bulkResult.unknown,
      expect.objectContaining({
        description: "Не підтверджено: 3",
        duration: Number.POSITIVE_INFINITY,
      }),
    );
    expect(selectedIds()).toEqual(bookIds);
    expect(bulkFavoriteRequests()).toHaveLength(1);
  });

  it("checks an unknown outcome with one read and never repeats the write", async () => {
    respondToBulk = () => {
      favoriteIds = new Set([BOOK_ID]);
      return Promise.reject(new TypeError("Failed to fetch"));
    };
    const view = await renderWithVisibleLibrary();
    expect(listReads()).toHaveLength(1);

    await act(() => view.current.actions.onSetFavorite({ bookIds, isFavorite: true }));

    expect(toast.loading).toHaveBeenCalledExactlyOnceWith(bulkResult.verifying);
    expect(toast.warning).toHaveBeenCalledExactlyOnceWith(
      bulkResult.unknown,
      expect.objectContaining({
        description: "Уже в потрібному стані: 1 із 3 · Не підтверджено: 2",
        id: "verification-toast",
      }),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(listReads()).toHaveLength(2);
    expect(bookReads()).toHaveLength(0);
    expect(bulkFavoriteRequests()).toHaveLength(1);
    expect(selectedIds()).toEqual([OTHER_BOOK_ID, THIRD_BOOK_ID]);
  });

  it("reads the exact books the filtered page no longer shows", async () => {
    respondToBulk = () => {
      favoriteIds = new Set(bookIds);
      listedIds = [];
      return Promise.reject(new TypeError("Failed to fetch"));
    };
    const view = await renderWithVisibleLibrary();

    let result: BulkActionResult | undefined;
    await act(async () => {
      result = await view.current.actions.onSetFavorite({ bookIds, isFavorite: true });
    });

    expect(bookReads()).toHaveLength(3);
    expect(toast.warning).toHaveBeenCalledExactlyOnceWith(
      bulkResult.alreadyAsRequested,
      expect.objectContaining({ description: "Уже в потрібному стані: 3 із 3" }),
    );
    expect(toast.success).not.toHaveBeenCalled();
    expect(result?.affected).toBe(0);
    expect(bulkFavoriteRequests()).toHaveLength(1);
    expect(selectedIds()).toEqual([]);
  });

  it("closes the previous unconfirmed message when the next change starts", async () => {
    respondToBulk = () => Promise.reject(new TypeError("Failed to fetch"));
    const view = await renderWithVisibleLibrary();
    const change = () =>
      view.current.actions
        .onSetFavorite({ bookIds, isFavorite: true })
        .then(() => undefined)
        .catch(() => undefined);

    await act(change);
    expect(toast.dismiss).not.toHaveBeenCalled();
    await act(change);

    expect(toast.dismiss).toHaveBeenCalledExactlyOnceWith("verification-toast");
  });
});
