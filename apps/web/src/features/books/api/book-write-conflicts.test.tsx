import { QueryClient } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCreateBookOrder } from "@/features/delivery/api/use-create-book-order";
import {
  useReceiveShipment,
  useReceiveShipments,
} from "@/features/delivery/api/use-order-shipment-actions";
import { useRemoveBooksFromList } from "@/features/lists/api/use-list-membership";
import { HTTP_STATUS } from "@/lib/api-errors";
import { queryClientWrapper } from "@/test-query-cache";

import {
  useBulkDeleteBooks,
  useBulkReadingStatus,
  useBulkSetFavorite,
  useDeleteBook,
  useToggleFavorite,
} from "./use-book-actions";
import { useSetBookLists } from "./use-book-lists";
import { useMarkOwned } from "./use-ownership";
import { useChangeReadingStatus } from "./use-reading-progress";
import { useRemoveFromQueue } from "./use-reading-queue";
import { useUpdateBook } from "./use-update-book";

const BOOK_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LIST_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const SHIPMENT_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const LOCKED = { status: HTTP_STATUS.locked };

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

type Writes = ReturnType<typeof setupWrites>["current"];

function setupWrites() {
  const client = new QueryClient();
  const { result } = renderHook(
    () => ({
      bulkDelete: useBulkDeleteBooks(),
      bulkFavorite: useBulkSetFavorite(),
      bulkReading: useBulkReadingStatus(),
      createOrder: useCreateBookOrder(),
      deleteBook: useDeleteBook(),
      editA: useUpdateBook(BOOK_A),
      favorite: useToggleFavorite(),
      markOwned: useMarkOwned(),
      reading: useChangeReadingStatus(),
      receive: useReceiveShipments(),
      receiveOne: useReceiveShipment(),
      removeFromList: useRemoveBooksFromList(LIST_ID),
      removeFromQueue: useRemoveFromQueue(),
      setLists: useSetBookLists(BOOK_A),
    }),
    { wrapper: queryClientWrapper(client) },
  );
  return result;
}

const SINGLE_WRITES: readonly [string, (writes: Writes) => Promise<unknown>][] = [
  ["a favorite", ({ favorite }) => favorite.mutateAsync({ id: BOOK_A, isFavorite: true })],
  ["an edit", ({ editA }) => editA.mutateAsync({ expectedEdit: {}, title: "Dune" })],
  ["an ownership change", ({ markOwned }) => markOwned.mutateAsync(BOOK_A)],
  [
    "a reading status",
    ({ reading }) => reading.mutateAsync({ id: BOOK_A, payload: { status: "reading" } }),
  ],
  ["a queue removal", ({ removeFromQueue }) => removeFromQueue.mutateAsync(BOOK_A)],
  ["a list removal", ({ removeFromList }) => removeFromList.mutateAsync([BOOK_A])],
  ["a saved set of lists", ({ setLists }) => setLists.mutateAsync({ listIds: [], newLists: [] })],
  [
    "a new order",
    ({ createOrder }) =>
      createOrder.mutateAsync({
        currency: "UAH",
        isFree: false,
        items: [{ bookId: BOOK_A, price: 1 }],
        storeName: "Store",
      }),
  ],
  [
    "a parcel receive",
    ({ receiveOne }) => receiveOne.mutateAsync({ relatedIds: [BOOK_A], shipmentId: SHIPMENT_ID }),
  ],
  ["a deletion", ({ deleteBook }) => deleteBook.mutateAsync(BOOK_A)],
];

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => new Promise(() => undefined));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function start(write: () => Promise<unknown>) {
  act(() => {
    write().catch(() => undefined);
  });
}

describe("refuseConflictingWrite", () => {
  it.each(SINGLE_WRITES)(
    "does not start %s of a book in a pending bulk write",
    async (_l, write) => {
      const writes = setupWrites();
      start(() =>
        writes.current.bulkReading.mutateAsync({
          bookIds: [BOOK_A, BOOK_B],
          readingStatus: "finished",
        }),
      );
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

      await act(() => expect(write(writes.current)).rejects.toMatchObject(LOCKED));

      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(SINGLE_WRITES)(
    "does not start a bulk write over a book with %s pending",
    async (_l, write) => {
      const writes = setupWrites();
      start(() => write(writes.current));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

      await act(() =>
        expect(writes.current.bulkDelete.mutateAsync([BOOK_A, BOOK_B])).rejects.toMatchObject(
          LOCKED,
        ),
      );

      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("lets writes of other books run at the same time", async () => {
    const writes = setupWrites();
    start(() => writes.current.bulkFavorite.mutateAsync({ bookIds: [BOOK_A], isFavorite: true }));
    start(() =>
      writes.current.bulkReading.mutateAsync({ bookIds: [BOOK_B], readingStatus: "finished" }),
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("lets two single writes of one book run as before", async () => {
    const writes = setupWrites();
    start(() => writes.current.markOwned.mutateAsync(BOOK_A));
    start(() => writes.current.favorite.mutateAsync({ id: BOOK_A, isFavorite: true }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("does not receive a parcel while one of its known books is being saved", async () => {
    const writes = setupWrites();
    start(() => writes.current.markOwned.mutateAsync(BOOK_A));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    await act(() =>
      expect(
        writes.current.receive.mutateAsync({
          expectedContents: [],
          relatedIds: [BOOK_A],
          shipmentIds: [SHIPMENT_ID],
        }),
      ).rejects.toMatchObject(LOCKED),
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("allows the book again once the bulk write has settled", async () => {
    const writes = setupWrites();
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ affected: 1, items: [{ bookId: BOOK_A, outcome: "succeeded" }] }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      ),
    );
    await act(() =>
      writes.current.bulkFavorite.mutateAsync({ bookIds: [BOOK_A], isFavorite: true }),
    );
    start(() => writes.current.markOwned.mutateAsync(BOOK_A));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });
});
