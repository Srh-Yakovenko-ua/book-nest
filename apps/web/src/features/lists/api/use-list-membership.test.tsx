import type { CustomListDetail } from "@app/shared";
import type { InfiniteData } from "@tanstack/react-query";

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { queryClientWrapper, seededClient } from "@/test-query-cache";

import { makeCustomListDetail, makeListBookView } from "../model/lists.fixtures";
import { listKeys } from "./list-keys";
import { useMoveListBook } from "./use-list-membership";

type ListPages = InfiniteData<CustomListDetail>;

const LIST_ID = "list-1";

const DETAIL_KEY = [...listKeys.detail(LIST_ID), { sort: "position" }];

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

function listOf(...ids: string[]): ListPages {
  const items = ids.map((id, index) => makeListBookView({ id, position: index + 1 }));
  return { pageParams: [1], pages: [makeCustomListDetail({ books: { items } })] };
}

function orderOf(list: ListPages | undefined): string[] {
  return (list?.pages ?? []).flatMap((page) => page.books.items.map(({ id }) => id));
}

function refused(): Response {
  return new Response(JSON.stringify({ message: "Conflict" }), {
    headers: { "Content-Type": "application/json" },
    status: 409,
  });
}

function setup() {
  const client = seededClient([]);
  client.setQueryData<ListPages>(DETAIL_KEY, listOf("a", "b", "c"));
  const answers: ((response: Response) => void)[] = [];
  fetchMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        answers.push(resolve);
      }),
  );
  const { result } = renderHook(
    () => ({ first: useMoveListBook(LIST_ID), second: useMoveListBook(LIST_ID) }),
    { wrapper: queryClientWrapper(client) },
  );

  return {
    answer: (index: number, response: Response) => act(async () => answers[index]?.(response)),
    client,
    order: () => orderOf(client.getQueryData<ListPages>(DETAIL_KEY)),
    result,
    sent: () => answers.length,
  };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useMoveListBook when the server refuses the move", () => {
  it("puts the book back and asks for the real order when nothing else changed", async () => {
    const { answer, client, order, result, sent } = setup();
    act(() => result.current.first.mutate({ bookId: "a", direction: "down" }));
    await waitFor(() => expect(sent()).toBe(1));
    expect(order()).toEqual(["b", "a", "c"]);

    await answer(0, refused());

    await waitFor(() => expect(result.current.first.isError).toBe(true));
    expect(order()).toEqual(["a", "b", "c"]);
    expect(client.getQueryState(DETAIL_KEY)?.isInvalidated).toBe(true);
  });

  it("does not bring back a book removed while the move was on its way", async () => {
    const { answer, client, order, result, sent } = setup();
    act(() => result.current.first.mutate({ bookId: "a", direction: "down" }));
    await waitFor(() => expect(sent()).toBe(1));
    client.setQueryData<ListPages>(DETAIL_KEY, listOf("b", "a"));

    await answer(0, refused());

    await waitFor(() => expect(result.current.first.isError).toBe(true));
    expect(order()).toEqual(["b", "a"]);
    expect(client.getQueryState(DETAIL_KEY)?.isInvalidated).toBe(true);
  });

  it("keeps a later move on screen and waits for it before asking for the order", async () => {
    const { answer, client, order, result, sent } = setup();
    act(() => result.current.first.mutate({ bookId: "a", direction: "down" }));
    await waitFor(() => expect(sent()).toBe(1));
    act(() => result.current.second.mutate({ bookId: "c", direction: "up" }));
    await waitFor(() => expect(sent()).toBe(2));

    await answer(0, refused());
    await waitFor(() => expect(result.current.first.isError).toBe(true));
    expect(order()).toEqual(["b", "c", "a"]);
    expect(client.getQueryState(DETAIL_KEY)?.isInvalidated).toBe(false);

    await answer(1, new Response(null, { status: 204 }));

    await waitFor(() => expect(client.getQueryState(DETAIL_KEY)?.isInvalidated).toBe(true));
  });
});
