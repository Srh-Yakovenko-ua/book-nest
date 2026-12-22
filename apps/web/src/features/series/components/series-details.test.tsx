import type { BookView, BulkActionResult } from "@app/shared";
import type { ReactNode } from "react";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useBulkSetFavorite } from "@/features/books/api/use-book-actions";
import { useReorderReadingQueue } from "@/features/books/api/use-reading-queue";
import { useApplySeriesOrderFix } from "@/features/books/api/use-series-order-check";
import { useUpdateBook } from "@/features/books/api/use-update-book";
import { makeBookView } from "@/features/books/components/book-details.fixtures";
import { linkSavedToast } from "@/lib/recovery-feedback";
import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor } from "@/test-utils";

import { seriesKeys } from "../api/series-keys";
import { useUpdateSeries } from "../api/use-update-series";
import {
  makeSeriesBookView,
  makeSeriesDetailsView,
  makeSeriesView,
} from "../model/series.fixtures";
import { SeriesDetails } from "./series-details";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const SERIES_ID = "series-1";
const OTHER_SERIES_ID = "series-2";
const BOOK_IN_SERIES = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOOK_OUTSIDE_SERIES = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const SERIES_NAME = "Емпіреї";
const OUTSIDE_ACTION = "Пошук у шапці";

const common = messages.common;
const states = messages.series.details.states;

const ILLUSTRATION = {
  error: "error-generic.png",
  notFound: "error-not-found.png",
} as const;

const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();

let bulkResult: BulkActionResult;
let detailStatus: number;
let queuedBookId: string;
let savedBookSeriesId: null | string;

function BookWritesProbe() {
  const saveBookInSeries = useUpdateBook(BOOK_IN_SERIES);
  const saveBookOutsideSeries = useUpdateBook(BOOK_OUTSIDE_SERIES);
  const setFavorite = useBulkSetFavorite();
  const fixOrder = useApplySeriesOrderFix();
  const reorderQueue = useReorderReadingQueue();
  const announce = (toastId: string) => ({
    onSuccess: (write: BookView | BulkActionResult) => linkSavedToast({ toastId, write }),
  });
  const input = { expectedEdit: {}, title: SERIES_NAME };
  return (
    <>
      <button onClick={() => saveBookInSeries.mutate(input, announce("in-series"))}>
        save the book in the series
      </button>
      <button onClick={() => saveBookOutsideSeries.mutate(input, announce("outside-series"))}>
        save the book outside the series
      </button>
      <button
        onClick={() =>
          setFavorite.mutate(
            { bookIds: [BOOK_IN_SERIES, BOOK_OUTSIDE_SERIES], isFavorite: true },
            announce("bulk"),
          )
        }
      >
        save several books
      </button>
      <button
        onClick={() =>
          fixOrder.mutate({
            fingerprint: "fingerprint-1",
            input: { expectedQueueVersion: "1", strategy: "ADD_NEXT_PREVIOUS_BEFORE" },
          })
        }
      >
        save the queue order
      </button>
      <button
        onClick={() =>
          reorderQueue.mutate([BOOK_OUTSIDE_SERIES, BOOK_IN_SERIES], {
            onSuccess: (write) => linkSavedToast({ toastId: "queue-move", write }),
          })
        }
      >
        save a queue move
      </button>
    </>
  );
}

function deferredDetail(status: number) {
  let answer: () => void = () => undefined;
  const answered = new Promise<void>((resolve) => {
    answer = resolve;
  });
  fetchMock.mockImplementation((input) => {
    const { pathname } = new URL(String(input), "http://localhost");
    if (pathname !== `/api/series/${SERIES_ID}`) return reply(input);
    detailStatus = status;
    return answered.then(() => reply(input));
  });
  return { answer };
}

function json(body: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      headers: { "Content-Type": "application/json" },
      status,
    }),
  );
}

function renderSeriesDetails() {
  return renderWithProviders(
    <NuqsTestingAdapter>
      <SeriesDetails id={SERIES_ID} />
    </NuqsTestingAdapter>,
  );
}

function reply(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const { pathname } = new URL(String(input), "http://localhost");
  if (pathname.startsWith("/api/books/bulk/")) return json(bulkResult);
  if (init?.method !== undefined && init.method !== "GET" && pathname.endsWith("/reorder")) {
    return json({ count: 0, items: [], totalCount: 0, totalPagesCount: 0 });
  }
  if (init?.method === "POST" && pathname.includes("fingerprint-1")) {
    return json({
      addedBookIds: [queuedBookId],
      changedBookIds: [],
      queueVersion: "2",
      resolvedFingerprint: "fingerprint-1",
      success: true,
    });
  }
  if (init?.method === "PATCH" && pathname.startsWith("/api/books/")) {
    const series = savedBookSeriesId === null ? null : makeSeriesView({ id: savedBookSeriesId });
    return json(makeBookView({ id: pathname.split("/").at(-1), series }));
  }
  if (init?.method === "PATCH") return json(makeSeriesView({ id: SERIES_ID, name: SERIES_NAME }));
  if (pathname === `/api/series/${SERIES_ID}`) {
    if (detailStatus !== 200) return json({ message: "boom" }, detailStatus);
    return json(
      makeSeriesDetailsView({
        books: [makeSeriesBookView({ id: BOOK_IN_SERIES })],
        id: SERIES_ID,
        name: SERIES_NAME,
      }),
    );
  }
  if (pathname.startsWith("/api/genres")) return json([]);
  return json({});
}

function SaveSeriesProbe() {
  const updateSeries = useUpdateSeries(SERIES_ID);
  return (
    <button
      onClick={() =>
        updateSeries.mutate(
          { name: SERIES_NAME },
          {
            onSuccess: (updated) =>
              linkSavedToast({ toastId: toast.success(SERIES_NAME), write: updated }),
          },
        )
      }
    >
      save series
    </button>
  );
}

beforeEach(() => {
  bulkResult = { affected: 0 };
  queuedBookId = BOOK_IN_SERIES;
  savedBookSeriesId = SERIES_ID;
  detailStatus = 200;
  fetchMock.mockReset();
  fetchMock.mockImplementation(reply);
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("SeriesDetails", () => {
  it("keeps the loaded series and shows the refresh banner when a refetch fails", async () => {
    const { queryClient } = renderSeriesDetails();
    await screen.findByRole("heading", { level: 1, name: SERIES_NAME });

    detailStatus = 500;
    await act(() =>
      queryClient.invalidateQueries({ exact: true, queryKey: seriesKeys.detail(SERIES_ID) }),
    );

    expect(await screen.findByText(common.refetchError)).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: SERIES_NAME })).toBeInTheDocument();
  });

  it("says once that a series was saved when only its refresh failed", async () => {
    vi.mocked(toast.success).mockReturnValueOnce("saved-series");
    renderWithProviders(
      <NuqsTestingAdapter>
        <SeriesDetails id={SERIES_ID} />
        <SaveSeriesProbe />
      </NuqsTestingAdapter>,
    );
    await screen.findByRole("heading", { level: 1, name: SERIES_NAME });

    detailStatus = 500;
    await userEvent.click(screen.getByRole("button", { name: "save series" }));

    expect(await screen.findByText(common.savedNotRefreshed)).toBeInTheDocument();
    expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
    await waitFor(() => expect(toast.dismiss).toHaveBeenCalledExactlyOnceWith("saved-series"));
  });

  describe("when a book was saved and the series refresh failed", () => {
    async function openSeriesWithFailingReads() {
      renderWithProviders(
        <NuqsTestingAdapter>
          <SeriesDetails id={SERIES_ID} />
          <BookWritesProbe />
        </NuqsTestingAdapter>,
      );
      await screen.findByRole("heading", { level: 1, name: SERIES_NAME });
      detailStatus = 500;
    }

    const queueMoves = () =>
      fetchMock.mock.calls.filter(([input]) => String(input).includes("/reorder")).length;

    const save = (book: string) =>
      userEvent.click(screen.getByRole("button", { name: `save ${book}` }));

    it.each([
      { book: "the book in the series", seriesId: SERIES_ID, toastId: "in-series", what: "edited" },
      { book: "the book in the series", seriesId: null, toastId: "in-series", what: "removed" },
      {
        book: "the book in the series",
        seriesId: OTHER_SERIES_ID,
        toastId: "in-series",
        what: "moved to another series",
      },
      {
        book: "the book outside the series",
        seriesId: SERIES_ID,
        toastId: "outside-series",
        what: "added or moved here",
      },
    ])("reports the save once for a book $what", async ({ book, seriesId, toastId }) => {
      savedBookSeriesId = seriesId;
      await openSeriesWithFailingReads();

      await save(book);

      expect(await screen.findByText(common.savedNotRefreshed)).toBeInTheDocument();
      await waitFor(() => expect(toast.dismiss).toHaveBeenCalledExactlyOnceWith(toastId));
    });

    it.each([OTHER_SERIES_ID, null])(
      "leaves the message of an independent book alone (series %s)",
      async (seriesId) => {
        savedBookSeriesId = seriesId;
        await openSeriesWithFailingReads();

        await save("the book outside the series");

        expect(await screen.findByText(common.refetchError)).toBeInTheDocument();
        expect(screen.queryByText(common.savedNotRefreshed)).not.toBeInTheDocument();

        savedBookSeriesId = SERIES_ID;
        await save("the book in the series");

        expect(await screen.findByText(common.savedNotRefreshed)).toBeInTheDocument();
        await waitFor(() => expect(toast.dismiss).toHaveBeenCalledExactlyOnceWith("in-series"));
      },
    );

    it.each([
      { banner: common.savedNotRefreshed, changedBook: BOOK_IN_SERIES, where: "in the series" },
      { banner: common.refetchError, changedBook: BOOK_OUTSIDE_SERIES, where: "elsewhere" },
    ])("judges a bulk write by the book it changed $where", async ({ banner, changedBook }) => {
      bulkResult = {
        affected: 1,
        items: [BOOK_IN_SERIES, BOOK_OUTSIDE_SERIES].map((bookId) => ({
          bookId,
          outcome: bookId === changedBook ? "succeeded" : "skipped",
        })),
      };
      await openSeriesWithFailingReads();

      await save("several books");

      expect(await screen.findByText(banner)).toBeInTheDocument();
    });

    it.each([
      { banner: common.savedNotRefreshed, bookId: BOOK_IN_SERIES, where: "from the series" },
      { banner: common.refetchError, bookId: BOOK_OUTSIDE_SERIES, where: "from elsewhere" },
    ])("judges a queue order fix by the book it queued $where", async ({ banner, bookId }) => {
      queuedBookId = bookId;
      await openSeriesWithFailingReads();

      await save("the queue order");

      expect(await screen.findByText(banner)).toBeInTheDocument();
    });

    it("leaves the message of a queue move alone", async () => {
      await openSeriesWithFailingReads();
      await save("a queue move");
      await waitFor(() => expect(queueMoves()).toBe(1));

      savedBookSeriesId = OTHER_SERIES_ID;
      await save("the book outside the series");

      expect(await screen.findByText(common.refetchError)).toBeInTheDocument();
      expect(screen.queryByText(common.savedNotRefreshed)).not.toBeInTheDocument();
    });

    it("only reads again on retry", async () => {
      await openSeriesWithFailingReads();
      await save("the book in the series");
      await screen.findByText(common.savedNotRefreshed);
      detailStatus = 200;
      fetchMock.mockClear();

      await userEvent.click(screen.getByRole("button", { name: common.retry }));

      await waitFor(() =>
        expect(screen.queryByText(common.savedNotRefreshed)).not.toBeInTheDocument(),
      );
      expect(fetchMock.mock.calls.map(([, init]) => init?.method ?? "GET")).toEqual(["GET"]);
    });
  });

  it("moves focus to the series title when a retried first load succeeds", async () => {
    detailStatus = 500;
    renderSeriesDetails();
    await screen.findByRole("heading", { name: states.errorTitle });

    detailStatus = 200;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    expect(await screen.findByRole("heading", { level: 1, name: SERIES_NAME })).toHaveFocus();
  });

  it("moves focus to the not-found title once a retried first load returns 404 and announces it once", async () => {
    detailStatus = 500;
    renderSeriesDetails();
    await screen.findByRole("heading", { name: states.errorTitle });
    expect(screen.getByRole("link", { name: states.back })).toHaveAttribute("href", "/series");

    detailStatus = 404;
    await userEvent.click(screen.getByRole("button", { name: common.retry }));

    expect(
      await screen.findByRole("heading", { level: 1, name: states.notFoundTitle }),
    ).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each([
    { outcome: "not found", status: 404, title: states.notFoundTitle },
    { outcome: "loaded", status: 200, title: SERIES_NAME },
  ])(
    "leaves focus where the reader moved it while a retried first load turned $outcome",
    async ({ status, title }) => {
      detailStatus = 500;
      renderWithProviders(
        <NuqsTestingAdapter>
          <button type="button">{OUTSIDE_ACTION}</button>
          <SeriesDetails id={SERIES_ID} />
        </NuqsTestingAdapter>,
      );
      await screen.findByRole("heading", { name: states.errorTitle });
      const retry = deferredDetail(status);

      await userEvent.click(screen.getByRole("button", { name: common.retry }));
      const outside = screen.getByRole("button", { name: OUTSIDE_ACTION });
      await userEvent.click(outside);
      await act(async () => retry.answer());

      expect(await screen.findByRole("heading", { level: 1, name: title })).not.toHaveFocus();
      expect(outside).toHaveFocus();
    },
  );

  it("announces the not-found state when the reader keeps focus elsewhere", async () => {
    detailStatus = 500;
    renderWithProviders(
      <NuqsTestingAdapter>
        <button type="button">{OUTSIDE_ACTION}</button>
        <SeriesDetails id={SERIES_ID} />
      </NuqsTestingAdapter>,
    );
    await screen.findByRole("heading", { name: states.errorTitle });
    const retry = deferredDetail(404);

    await userEvent.click(screen.getByRole("button", { name: common.retry }));
    await userEvent.click(screen.getByRole("button", { name: OUTSIDE_ACTION }));
    await act(async () => retry.answer());

    expect(await screen.findByRole("alert")).toHaveTextContent(states.notFoundTitle);
  });

  it("replaces the loaded series with the not-found state when a refetch returns 404", async () => {
    const { queryClient } = renderSeriesDetails();
    await screen.findByRole("heading", { level: 1, name: SERIES_NAME });

    detailStatus = 404;
    await act(() =>
      queryClient.invalidateQueries({ exact: true, queryKey: seriesKeys.detail(SERIES_ID) }),
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: states.notFoundTitle }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: SERIES_NAME })).not.toBeInTheDocument();
    expect(screen.queryByRole("tablist")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: states.back })).toHaveAttribute("href", "/series");
    expect(screen.queryByRole("button", { name: common.retry })).not.toBeInTheDocument();
    expect(screen.queryByText(common.refetchError)).not.toBeInTheDocument();
  });

  it.each([400, 403])(
    "shows the unavailable state without a retry when the first load returns %i",
    async (status) => {
      detailStatus = status;
      renderSeriesDetails();

      expect(
        await screen.findByRole("heading", { level: 1, name: states.notFoundTitle }),
      ).toBeInTheDocument();
      expect(screen.getByRole("link", { name: states.back })).toHaveAttribute("href", "/series");
      expect(screen.queryByRole("button", { name: common.retry })).not.toBeInTheDocument();
    },
  );
});

describe("SeriesDetails illustrations", () => {
  it("shows the not-found art when the first load returns 404", async () => {
    detailStatus = 404;
    renderSeriesDetails();

    await screen.findByRole("heading", { name: states.notFoundTitle });
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(ILLUSTRATION.notFound),
    );
  });

  it("shows the generic error art when the first load fails", async () => {
    detailStatus = 500;
    renderSeriesDetails();

    await screen.findByRole("heading", { name: states.errorTitle });
    expect(screen.getByRole("presentation")).toHaveAttribute(
      "src",
      expect.stringContaining(ILLUSTRATION.error),
    );
  });
});
