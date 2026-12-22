import type { BulkActionResult } from "@app/shared";
import type { QueryClient } from "@tanstack/react-query";

import { useQueryClient } from "@tanstack/react-query";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RefetchErrorBanner } from "@/components/refetch-error-banner";
import { Toaster } from "@/components/ui/sonner";
import { linkSavedToast } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { makeBookDetailsView, makeBookView } from "../components/book-details.fixtures";
import { useRemoveFromQueueWithUndo } from "../model/use-remove-from-queue-with-undo";
import { bookKeys } from "./book-keys";
import { useBook } from "./use-book";
import { useBulkSetFavorite, useToggleFavorite } from "./use-book-actions";
import { useCreateLoansBatch } from "./use-create-loans-batch";
import { useChangeReadingStatus } from "./use-reading-progress";
import { useUnreadBookSave } from "./use-unread-book-save";

const BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_BOOK_ID = "aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb";
const OTHER_SAVED_TOAST = "Статус іншої книги змінено";
const SAVED_TOAST = "Статус змінено";
const UNDO_TOAST = "Книгу прибрано з черги";

const QUEUE_REMOVAL = {
  count: 0,
  items: [],
  removed: { bookId: BOOK_ID, guardVersion: 1, previousPosition: 1 },
  totalCount: 0,
  totalPagesCount: 0,
};

const { refetchError, retry, savedNotRefreshed } = messages.common;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let bulkResult: BulkActionResult;
let isReadFailing: boolean;

function BookProbe() {
  const queryClient = useQueryClient();
  const book = useBook(BOOK_ID);
  const changeStatus = useChangeReadingStatus();
  const setFavorite = useBulkSetFavorite();
  const toggleFavorite = useToggleFavorite();
  const lendBooks = useCreateLoansBatch();
  const queueRemoval = useRemoveFromQueueWithUndo();
  const hasUnreadSave = useUnreadBookSave({ bookId: BOOK_ID, read: book });

  const changeStatusOf = (id: string) =>
    changeStatus.mutate(
      { id, payload: { status: "reading" } },
      {
        onSuccess: (saved) =>
          linkSavedToast({
            toastId: toast.success(id === BOOK_ID ? SAVED_TOAST : OTHER_SAVED_TOAST),
            write: saved,
          }),
      },
    );

  return (
    <>
      <RefetchErrorBanner
        state={
          book.isRefetchError
            ? { hasUnreadSave, isRetrying: book.isRefetching, onRetry: () => void book.refetch() }
            : null
        }
      />
      <p>{book.data?.title}</p>
      <button onClick={() => changeStatusOf(BOOK_ID)}>change this book</button>
      <button onClick={() => changeStatusOf(OTHER_BOOK_ID)}>change another book</button>
      <button onClick={() => toggleFavorite.mutate({ id: BOOK_ID, isFavorite: true })}>
        mark as favorite
      </button>
      <button
        onClick={() => setFavorite.mutate({ bookIds: [BOOK_ID, OTHER_BOOK_ID], isFavorite: true })}
      >
        change several books
      </button>
      <button
        onClick={() =>
          lendBooks.mutate({
            bookIds: [BOOK_ID],
            direction: "lent",
            loanContactId: OTHER_BOOK_ID,
            loanDate: "2026-01-05",
          })
        }
      >
        lend this book
      </button>
      <button
        onClick={() => void queueRemoval.remove({ bookId: BOOK_ID, settingsLoss: ["priority"] })}
      >
        remove from the queue for good
      </button>
      <button onClick={() => void refreshBook(queryClient)}>refresh</button>
      <Toaster />
    </>
  );
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status: 200,
  });
}

function refreshBook(queryClient: QueryClient) {
  return queryClient.invalidateQueries({ queryKey: bookKeys.detail(BOOK_ID) });
}

function requestCount(method: "GET" | "write") {
  return fetchMock.mock.calls.filter(
    ([, init]) => ((init?.method ?? "GET") === "GET") === (method === "GET"),
  ).length;
}

beforeEach(async () => {
  bulkResult = { affected: 0 };
  isReadFailing = false;
  fetchMock.mockReset();
  fetchMock.mockImplementation((input, init) => {
    if (init?.method === "DELETE") return Promise.resolve(jsonResponse(QUEUE_REMOVAL));
    if (String(input).includes("/loans")) {
      return Promise.resolve(jsonResponse({ createdBookIds: [BOOK_ID] }));
    }
    if ((init?.method ?? "GET") !== "GET") {
      const isBulk = String(input).includes("/bulk/");
      return Promise.resolve(jsonResponse(isBulk ? bulkResult : makeBookView()));
    }
    if (isReadFailing) return Promise.resolve(new Response("{}", { status: 503 }));
    return Promise.resolve(jsonResponse(makeBookDetailsView({ id: BOOK_ID, title: "Dune" })));
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.restoreAllMocks();
  act(() => {
    toast.dismiss();
  });
  vi.unstubAllGlobals();
});

async function openProbeWithFailingReads() {
  renderWithProviders(<BookProbe />);
  await screen.findByText("Dune");
  isReadFailing = true;
}

describe("a confirmed save whose refresh failed", () => {
  it("is told once, and the retry only reads", async () => {
    await openProbeWithFailingReads();
    act(() => {
      toast.success(UNDO_TOAST, { action: { label: "Повернути", onClick: vi.fn() } });
    });

    await userEvent.click(screen.getByRole("button", { name: "change this book" }));

    expect(await screen.findByText(savedNotRefreshed)).toBeInTheDocument();
    expect(screen.queryByText(refetchError)).not.toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(SAVED_TOAST)).not.toBeInTheDocument());
    expect(screen.getByText(UNDO_TOAST)).toBeInTheDocument();
    expect(screen.getByText("Dune")).toBeInTheDocument();

    isReadFailing = false;
    const readsBefore = requestCount("GET");
    await userEvent.click(screen.getByRole("button", { name: retry }));

    await waitFor(() => expect(screen.queryByText(savedNotRefreshed)).not.toBeInTheDocument());
    expect(requestCount("GET")).toBe(readsBefore + 1);
    expect(requestCount("write")).toBe(1);
  });

  it("keeps the success message of another book saved at the same time", async () => {
    await openProbeWithFailingReads();

    await userEvent.click(screen.getByRole("button", { name: "change another book" }));
    await userEvent.click(screen.getByRole("button", { name: "change this book" }));

    expect(await screen.findByText(savedNotRefreshed)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(SAVED_TOAST)).not.toBeInTheDocument());
    expect(screen.getByText(OTHER_SAVED_TOAST)).toBeInTheDocument();
  });

  it("covers books lent together", async () => {
    await openProbeWithFailingReads();

    await userEvent.click(screen.getByRole("button", { name: "lend this book" }));

    expect(await screen.findByText(savedNotRefreshed)).toBeInTheDocument();
  });

  it("replaces the message of a queue removal that offers no undo", async () => {
    const announce = vi.spyOn(toast, "success");
    await openProbeWithFailingReads();

    await userEvent.click(screen.getByRole("button", { name: "remove from the queue for good" }));

    expect(await screen.findByText(savedNotRefreshed)).toBeInTheDocument();
    expect(announce).toHaveBeenCalledExactlyOnceWith(messages.readingQueue.remove.toast);
    await waitFor(() =>
      expect(screen.queryByText(messages.readingQueue.remove.toast)).not.toBeInTheDocument(),
    );
  });

  it("covers a favorite mark that was already shown before the answer", async () => {
    await openProbeWithFailingReads();

    await userEvent.click(screen.getByRole("button", { name: "mark as favorite" }));

    expect(await screen.findByText(savedNotRefreshed)).toBeInTheDocument();
  });

  it("replaces the success message of every further save while reads keep failing", async () => {
    const announce = vi.spyOn(toast, "success");
    await openProbeWithFailingReads();
    await userEvent.click(screen.getByRole("button", { name: "change this book" }));
    await screen.findByText(savedNotRefreshed);
    await waitFor(() => expect(screen.queryByText(SAVED_TOAST)).not.toBeInTheDocument());

    await userEvent.click(screen.getByRole("button", { name: "change this book" }));

    await waitFor(() => expect(announce).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(SAVED_TOAST)).not.toBeInTheDocument());
    expect(screen.getByText(savedNotRefreshed)).toBeInTheDocument();
  });

  it("is not claimed for a plain refresh", async () => {
    await openProbeWithFailingReads();

    await userEvent.click(screen.getByRole("button", { name: "refresh" }));

    expect(await screen.findByText(refetchError)).toBeInTheDocument();
    expect(screen.queryByText(savedNotRefreshed)).not.toBeInTheDocument();
  });

  it.each<[string, BulkActionResult]>([
    ["changed nothing", { affected: 0 }],
    [
      "failed for this book",
      {
        affected: 1,
        items: [
          { bookId: BOOK_ID, outcome: "failed" },
          { bookId: OTHER_BOOK_ID, outcome: "succeeded" },
        ],
      },
    ],
  ])("is not claimed when a write of several books %s", async (_, result) => {
    bulkResult = result;
    await openProbeWithFailingReads();

    await userEvent.click(screen.getByRole("button", { name: "change several books" }));
    await userEvent.click(screen.getByRole("button", { name: "refresh" }));

    expect(await screen.findByText(refetchError)).toBeInTheDocument();
    expect(screen.queryByText(savedNotRefreshed)).not.toBeInTheDocument();
  });

  it("is not claimed for this book when another book was saved", async () => {
    await openProbeWithFailingReads();

    await userEvent.click(screen.getByRole("button", { name: "change another book" }));

    expect(await screen.findByText(refetchError)).toBeInTheDocument();
    expect(screen.queryByText(savedNotRefreshed)).not.toBeInTheDocument();
  });
});
