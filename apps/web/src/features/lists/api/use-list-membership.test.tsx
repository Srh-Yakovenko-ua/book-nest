import type { CustomListDetail } from "@app/shared";
import type { InfiniteData } from "@tanstack/react-query";

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BULK_WRITE } from "@/features/books/api/book-write-conflicts";
import { HTTP_STATUS } from "@/lib/api-errors";
import { queryClientWrapper, seededClient } from "@/test-query-cache";

import { makeCustomListDetail, makeListBookView } from "../model/lists.fixtures";
import { listKeys } from "./list-keys";
import {
  useMoveListBook,
  useMoveListBookToPosition,
  useRemoveBooksFromList,
  useReturnBooksToList,
} from "./use-list-membership";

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

const LOCKED = { status: HTTP_STATUS.locked };

const OTHER_LIST_ID = "list-2";

type ListWrites = ReturnType<typeof useListWrites>;

function setupWrites() {
  const client = seededClient([]);
  client.setQueryData<ListPages>(DETAIL_KEY, listOf("a", "b", "c"));
  const answers: ((response: Response) => void)[] = [];
  fetchMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        answers.push(resolve);
      }),
  );
  const { result } = renderHook(useListWrites, { wrapper: queryClientWrapper(client) });

  return {
    answer: (index: number, response: Response) => act(async () => answers[index]?.(response)),
    client,
    list: () => client.getQueryData<ListPages>(DETAIL_KEY),
    sent: () => answers.length,
    start: async (write: (writes: ListWrites) => Promise<unknown>) => {
      const onRefused = vi.fn();
      await act(async () => {
        write(result.current).catch(onRefused);
      });
      return onRefused;
    },
  };
}

function unlinked(): Response {
  return new Response(
    JSON.stringify({ bookCount: 2, removed: 0, removedItems: [], unchanged: [] }),
    { headers: { "Content-Type": "application/json" }, status: 200 },
  );
}

function useListWrites() {
  return {
    moveStep: useMoveListBook(LIST_ID),
    moveToPosition: useMoveListBookToPosition(LIST_ID),
    undo: useReturnBooksToList(LIST_ID),
    unlink: useRemoveBooksFromList(LIST_ID, { meta: BULK_WRITE }),
    unlinkElsewhere: useRemoveBooksFromList(OTHER_LIST_ID, { meta: BULK_WRITE }),
    unlinkOne: useRemoveBooksFromList(LIST_ID),
  };
}

const REORDERS: readonly [string, (writes: ListWrites, bookId: string) => Promise<unknown>][] = [
  ["a step move", ({ moveStep }, bookId) => moveStep.mutateAsync({ bookId, direction: "down" })],
  [
    "a move to a position",
    ({ moveToPosition }, bookId) => moveToPosition.mutateAsync({ bookId, position: 3 }),
  ],
];

const BULK_LINK_WRITES: readonly [string, (writes: ListWrites) => Promise<unknown>][] = [
  ["bulk unlink", ({ unlink }) => unlink.mutateAsync(["a", "b"])],
  ["bulk undo", ({ undo }) => undo.mutateAsync([{ bookId: "a", returnToken: "token" }])],
];

describe.each(REORDERS)("%s next to bulk list writes", (_reorder, reorder) => {
  it.each(BULK_LINK_WRITES)("holds back a %s of the book being moved", async (_write, write) => {
    const { client, list, sent, start } = setupWrites();
    await start((current) => reorder(current, "a"));
    expect(sent()).toBe(1);
    const shown = list();

    const onRefused = await start(write);

    expect(onRefused).toHaveBeenCalledWith(expect.objectContaining(LOCKED));
    expect(sent()).toBe(1);
    expect(list()).toBe(shown);
    expect(client.getQueryState(DETAIL_KEY)?.isInvalidated).toBe(false);
  });

  it.each(BULK_LINK_WRITES)(
    "is refused during a %s of the same book and leaves the cache alone",
    async (_write, write) => {
      const { client, list, sent, start } = setupWrites();
      await start(write);
      expect(sent()).toBe(1);
      const shown = list();

      const onRefused = await start((current) => reorder(current, "a"));

      expect(onRefused).toHaveBeenCalledWith(expect.objectContaining(LOCKED));
      expect(sent()).toBe(1);
      expect(list()).toBe(shown);
      expect(client.getQueryState(DETAIL_KEY)?.isInvalidated).toBe(false);
    },
  );

  it("runs next to an unlink of other books in the same list", async () => {
    const { sent, start } = setupWrites();
    await start(({ unlink }) => unlink.mutateAsync(["b"]));
    await start((current) => reorder(current, "a"));

    expect(sent()).toBe(2);
  });

  it("runs next to an unlink of the same book from another list", async () => {
    const { sent, start } = setupWrites();
    await start((current) => reorder(current, "a"));
    await start(({ unlinkElsewhere }) => unlinkElsewhere.mutateAsync(["a"]));

    expect(sent()).toBe(2);
  });

  it("runs next to a single unlink as before", async () => {
    const { sent, start } = setupWrites();
    await start(({ unlinkOne }) => unlinkOne.mutateAsync(["a"]));
    await start((current) => reorder(current, "a"));

    expect(sent()).toBe(2);
  });

  it("is available again once the unlink has settled", async () => {
    const { answer, sent, start } = setupWrites();
    await start(({ unlink }) => unlink.mutateAsync(["a"]));
    await answer(0, unlinked());
    await start((current) => reorder(current, "a"));

    expect(sent()).toBe(2);
  });

  it("lets the unlink run once the move has settled", async () => {
    const { answer, sent, start } = setupWrites();
    await start((current) => reorder(current, "a"));
    await answer(0, new Response(null, { status: 204 }));
    await start(({ unlink }) => unlink.mutateAsync(["a"]));

    expect(sent()).toBe(2);
  });
});
