import type { ReactNode } from "react";

import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { createTestQueryClient, waitFor } from "@/test-utils";

import { makeStoreLink } from "../model/books-to-buy.fixtures";
import { useDeleteStoreLinkWithUndo } from "./use-delete-store-link-with-undo";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() }),
}));

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const copy = messages.booksToBuy.storeLinks;
const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("useDeleteStoreLinkWithUndo", () => {
  it("confirms the delete with an undo action when the hook unmounts before the server answers", async () => {
    let answerDelete: (response: Response) => void = () => {};
    fetchMock.mockImplementation((input, init) => {
      if (init?.method !== "DELETE") {
        return Promise.reject(new Error(`unexpected fetch: ${String(input)}`));
      }
      return new Promise<Response>((resolve) => {
        answerDelete = resolve;
      });
    });
    const client = createTestQueryClient();
    function Providers({ children }: { children: ReactNode }) {
      return (
        <NextIntlClientProvider locale="uk" messages={messages}>
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        </NextIntlClientProvider>
      );
    }
    const { result, unmount } = renderHook(() => useDeleteStoreLinkWithUndo(BOOK_ID), {
      wrapper: Providers,
    });

    act(() => result.current.deleteWithUndo(makeStoreLink({ bookId: BOOK_ID, id: "link-1" })));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/books/${BOOK_ID}/store-links/link-1`),
        expect.objectContaining({ method: "DELETE" }),
      ),
    );
    unmount();
    await act(async () => answerDelete(new Response(null, { status: 204 })));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Посилання «Yakaboo» видалено", {
        action: expect.objectContaining({ label: copy.undo, onClick: expect.any(Function) }),
      }),
    );
  });

  it("sends a single DELETE when the same link is deleted twice before the server answers", async () => {
    let answerDelete: (response: Response) => void = () => {};
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answerDelete = resolve;
        }),
    );
    const { result } = renderHook(() => useDeleteStoreLinkWithUndo(BOOK_ID), {
      wrapper: freshProviders(),
    });
    const link = makeStoreLink({ bookId: BOOK_ID, id: "link-1", storeName: "Readeat" });

    act(() => {
      result.current.deleteWithUndo(link);
      result.current.deleteWithUndo(link);
    });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/books/${BOOK_ID}/store-links/link-1`),
        expect.objectContaining({ method: "DELETE" }),
      ),
    );
    await act(async () => answerDelete(new Response(null, { status: 204 })));

    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    expect(toast.success).toHaveBeenCalledWith("Посилання «Readeat» видалено", expect.anything());
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE")).toHaveLength(1);
  });

  it("re-creates the deleted link from its stored fields when the undo is pressed", async () => {
    const link = makeStoreLink({
      bookId: BOOK_ID,
      currency: "UAH",
      id: "link-1",
      price: 320,
      storeName: "Readeat",
      url: "https://readeat.com/last-wish",
    });
    fetchMock.mockImplementation((_input, init) => {
      if (init?.method === "DELETE") return Promise.resolve(new Response(null, { status: 204 }));
      if (init?.method === "POST") {
        return Promise.resolve(
          new Response(JSON.stringify({ ...link, id: "link-2" }), {
            headers: { "Content-Type": "application/json" },
            status: 201,
          }),
        );
      }
      return Promise.reject(new Error("unexpected fetch"));
    });
    const { result } = renderHook(() => useDeleteStoreLinkWithUndo(BOOK_ID), {
      wrapper: freshProviders(),
    });

    act(() => result.current.deleteWithUndo(link));
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    act(() => lastUndoAction()?.onClick());

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining(`/api/books/${BOOK_ID}/store-links`),
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const createCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(createCall?.[1]?.body))).toEqual({
      currency: "UAH",
      price: 320,
      storeName: "Readeat",
      url: "https://readeat.com/last-wish",
    });
  });
});

function freshProviders() {
  const client = createTestQueryClient();
  return function Providers({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider locale="uk" messages={messages}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </NextIntlClientProvider>
    );
  };
}

function lastUndoAction() {
  const action = vi.mocked(toast.success).mock.lastCall?.[1]?.action;
  if (typeof action !== "object" || action === null) return undefined;
  return action as unknown as { label: string; onClick: () => void };
}
