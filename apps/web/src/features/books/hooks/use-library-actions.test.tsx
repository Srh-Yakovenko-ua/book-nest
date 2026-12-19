import type { ReactNode } from "react";

import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { createTestQueryClient, waitFor } from "@/test-utils";

import { makeBookView } from "../components/book-details.fixtures";
import { useLibraryActions } from "./use-library-actions";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const OTHER_BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";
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

function setup() {
  const client = createTestQueryClient();
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  }
  return renderHook(() => useLibraryActions(), { wrapper });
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
