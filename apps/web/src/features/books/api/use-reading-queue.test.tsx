import type { ReadingQueueView } from "@app/shared";

import { ReorderReadingQueueInputSchema } from "@app/shared";
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper } from "@/test-query-cache";

import { makeBookView } from "../components/book-details.fixtures";
import { readingQueueKeys } from "./reading-queue-keys";
import { useAddToReadingQueue, useReadingQueue, useReorderReadingQueue } from "./use-reading-queue";

const BOOKS = {
  added: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  first: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  second: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
} as const;

const PATHS = { queue: "/api/reading-queue", reorder: "/api/reading-queue/reorder" } as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let answerReorder: (order: readonly string[]) => Promise<Response>;
let readQueue: () => Promise<Response>;
let serverOrder: readonly string[];

beforeEach(() => {
  serverOrder = [BOOKS.first, BOOKS.second];
  answerReorder = (order) => {
    serverOrder = order;
    return Promise.resolve(jsonResponse(queueOf(order)));
  };
  readQueue = () => Promise.resolve(jsonResponse(queueOf(serverOrder)));
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    const path = String(input);
    if (path === PATHS.reorder) return answerReorder(requestedOrder(init));
    if (path !== PATHS.queue) return Promise.reject(new Error(`unexpected fetch: ${path}`));
    if (init?.method !== "POST") return readQueue();
    serverOrder = [...serverOrder, BOOKS.added];
    return Promise.resolve(jsonResponse(queueOf(serverOrder)));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useReorderReadingQueue", () => {
  it("keeps a book added meanwhile when the reorder fails", async () => {
    const failedReorder = heldResponse();
    answerReorder = () => failedReorder.response;
    const { result } = await openQueue();
    act(() => result.current.reorder.mutate([BOOKS.second, BOOKS.first]));
    await waitFor(() => expect(shownOrder(result)).toEqual([BOOKS.second, BOOKS.first]));

    act(() => result.current.add.mutate({ bookId: BOOKS.added, placement: "end" }));
    await waitFor(() => expect(result.current.add.isSuccess).toBe(true));
    expect(queueReadCount()).toBe(1);
    failedReorder.answer(serverError());

    await waitFor(() =>
      expect(shownOrder(result)).toEqual([BOOKS.first, BOOKS.second, BOOKS.added]),
    );
    expect(queueReadCount()).toBe(2);
  });

  it("puts the previous order back at once when nothing else touched the queue", async () => {
    const failedReorder = heldResponse();
    answerReorder = () => failedReorder.response;
    const { result } = await openQueue();
    act(() => result.current.reorder.mutate([BOOKS.second, BOOKS.first]));
    await waitFor(() => expect(shownOrder(result)).toEqual([BOOKS.second, BOOKS.first]));
    readQueue = () => heldResponse().response;

    failedReorder.answer(serverError());

    await waitFor(() => expect(result.current.reorder.isError).toBe(true));
    await waitFor(() => expect(shownOrder(result)).toEqual([BOOKS.first, BOOKS.second]));
    await waitFor(() => expect(queueReadCount()).toBe(2));
  });

  it("sends the second reorder only after the first one is answered", async () => {
    const firstReorder = heldResponse();
    const answerAtOnce = answerReorder;
    answerReorder = () => firstReorder.response;
    const { result } = await openQueue();

    act(() => result.current.reorder.mutate([BOOKS.second, BOOKS.first]));
    act(() => result.current.reorder.mutate([BOOKS.first, BOOKS.second]));
    await waitFor(() => expect(reorderRequests()).toHaveLength(1));
    answerReorder = answerAtOnce;
    firstReorder.answer(jsonResponse(queueOf([BOOKS.second, BOOKS.first])));

    await waitFor(() => expect(result.current.reorder.isSuccess).toBe(true));
    expect(reorderRequests()).toEqual([
      [BOOKS.second, BOOKS.first],
      [BOOKS.first, BOOKS.second],
    ]);
    await waitFor(() => expect(result.current.queue.isFetching).toBe(false));
    expect(shownOrder(result)).toEqual([BOOKS.first, BOOKS.second]);
  });

  it("ignores a queue read that started before the reorder and answers after it", async () => {
    const lateRead = heldResponse();
    const { client, result } = await openQueue();
    readQueue = () => lateRead.response;
    act(() => void client.invalidateQueries({ queryKey: readingQueueKeys.queue() }));
    await waitFor(() => expect(queueReadCount()).toBe(2));

    await act(() => result.current.reorder.mutateAsync([BOOKS.second, BOOKS.first]));
    lateRead.answer(jsonResponse(queueOf([BOOKS.first, BOOKS.second])));

    await waitFor(() => expect(result.current.queue.isFetching).toBe(false));
    expect(shownOrder(result)).toEqual([BOOKS.second, BOOKS.first]);
  });
});

function heldResponse() {
  let answer: (response: Response) => void = () => undefined;
  const response = new Promise<Response>((resolve) => {
    answer = resolve;
  });
  return { answer: (body: Response) => answer(body), response };
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

async function openQueue() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const view = renderHook(
    () => ({
      add: useAddToReadingQueue(),
      queue: useReadingQueue(),
      reorder: useReorderReadingQueue(),
    }),
    { wrapper: queryClientWrapper(client) },
  );
  await waitFor(() => expect(view.result.current.queue.isSuccess).toBe(true));
  return { ...view, client };
}

function queueOf(order: readonly string[]): ReadingQueueView {
  return {
    count: order.length,
    items: order.map((id, index) => ({ book: makeBookView({ id }), position: index + 1 })),
    totalCount: order.length,
    totalPagesCount: order.length,
  };
}

function queueReadCount(): number {
  return fetchMock.mock.calls.filter(
    ([input, init]) => String(input) === PATHS.queue && (init?.method ?? "GET") === "GET",
  ).length;
}

function reorderRequests(): string[][] {
  return fetchMock.mock.calls.flatMap(([input, init]) =>
    String(input) === PATHS.reorder ? [requestedOrder(init)] : [],
  );
}

function requestedOrder(init: RequestInit | undefined): string[] {
  return ReorderReadingQueueInputSchema.parse(JSON.parse(String(init?.body))).order;
}

function serverError(): Response {
  return new Response(JSON.stringify({ message: "boom" }), { status: 500 });
}

function shownOrder(result: {
  current: { queue: { data: ReadingQueueView | undefined } };
}): string[] {
  return result.current.queue.data?.items.map(({ book }) => book.id) ?? [];
}
