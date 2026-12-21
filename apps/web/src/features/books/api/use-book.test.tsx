import { focusManager } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper } from "@/test-query-cache";
import { createTestQueryClient, waitFor } from "@/test-utils";

import { makeBookDetailsView } from "../components/book-details.fixtures";
import { bookKeys } from "./book-keys";
import { useBook } from "./use-book";

const FRESH_BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000001";
const STALE_BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-000000000002";

const fetchMock = vi.fn<(input: RequestInfo | URL) => Promise<Response>>();

let respond: (bookId: string) => Response;

function bookResponse(bookId: string): Response {
  return new Response(JSON.stringify(makeBookDetailsView({ id: bookId })), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

async function markStale(client: ReturnType<typeof createTestQueryClient>, bookId: string) {
  await act(() =>
    client.invalidateQueries({ queryKey: bookKeys.detail(bookId), refetchType: "none" }),
  );
}

function readsOf(bookId: string) {
  return fetchMock.mock.calls.filter(([input]) => String(input).endsWith(`/api/books/${bookId}`));
}

function returnToTab() {
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
}

beforeEach(() => {
  respond = bookResponse;
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
  fetchMock.mockImplementation((input) =>
    Promise.resolve(respond(String(input).split("/").at(-1) ?? "")),
  );
});

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.unstubAllGlobals();
});

describe("useBook on window focus", () => {
  it("reads a stale visible book once and leaves a fresh one alone", async () => {
    const client = createTestQueryClient({ staleTime: Infinity });
    const { result } = renderHook(
      () => ({ fresh: useBook(FRESH_BOOK_ID), stale: useBook(STALE_BOOK_ID) }),
      { wrapper: queryClientWrapper(client) },
    );
    await waitFor(() => expect(result.current.fresh.isSuccess).toBe(true));
    await waitFor(() => expect(result.current.stale.isSuccess).toBe(true));
    await markStale(client, STALE_BOOK_ID);

    returnToTab();

    await waitFor(() => expect(readsOf(STALE_BOOK_ID)).toHaveLength(2));
    await waitFor(() => expect(result.current.stale.isFetching).toBe(false));
    expect(readsOf(STALE_BOOK_ID)).toHaveLength(2);
    expect(readsOf(FRESH_BOOK_ID)).toHaveLength(1);
  });

  it("keeps the last book when the refresh on focus fails", async () => {
    const client = createTestQueryClient({ staleTime: Infinity });
    const { result } = renderHook(() => useBook(STALE_BOOK_ID), {
      wrapper: queryClientWrapper(client),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await markStale(client, STALE_BOOK_ID);
    respond = () => new Response("{}", { status: 500 });

    returnToTab();

    await waitFor(() => expect(result.current.isRefetchError).toBe(true));
    expect(result.current.data?.id).toBe(STALE_BOOK_ID);
  });
});
