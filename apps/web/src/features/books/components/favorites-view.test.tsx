import "@testing-library/jest-dom/vitest";

import type { BookView, FavoritesSummaryView, LibraryQuickCounts } from "@app/shared";
import type { ReactNode } from "react";
import type { Action, ExternalToast } from "sonner";

import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { act } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen, userEvent, waitFor, within } from "@/test-utils";

import { bookKeys } from "../api/book-keys";
import { makeBookView } from "./book-details.fixtures";
import { FavoritesView } from "./favorites-view";

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ children, href }: { children: ReactNode; href: string }) => (
    <a href={href}>{children}</a>
  ),
  usePathname: () => "/favorites",
  useRouter: () => ({ push: routerPush, replace: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    dismiss: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  }),
}));

const fetchMock = vi.fn();

let respondToBookUpdate: () => Promise<Response> | Response;
let respondToBulkDelete: () => Response;
let respondToDeletePreview: (bookIds: string[]) => Response;
let favoriteBooks: BookView[];
let libraryTotal: number;
let respondToOverview: () => Response;

const library = messages.books.library;
const selectionMode = messages.common.bulkSelection.mode;
const FAVORITE_TITLE = "Останнє бажання";
const collection = messages.common.collection;
const filterCopy = messages.common.filters;

const QUICK_COUNTS: LibraryQuickCounts = {
  all: 6,
  borrowed: 0,
  favorites: 6,
  finished: 2,
  in_transit: 0,
  reading: 3,
  series: 4,
  solo: 2,
  want_to_buy: 0,
  want_to_read: 1,
};

const FAVORITES_SUMMARY: FavoritesSummaryView = {
  averageRating: null,
  finished: 21,
  reading: 22,
  series: 23,
  solo: 24,
  topGenres: [],
  topTags: [],
  total: 47,
  unrated: 0,
  wantToRead: 25,
};

const EMPTY_FAVORITES_SUMMARY: FavoritesSummaryView = {
  averageRating: null,
  finished: 0,
  reading: 0,
  series: 0,
  solo: 0,
  topGenres: [],
  topTags: [],
  total: 0,
  unrated: 0,
  wantToRead: 0,
};

function bookUpdateBodies(): unknown[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method === "PATCH")
    .map(([, init]): unknown => JSON.parse(String(init?.body)));
}

function chip(name: string): HTMLElement {
  const match = screen
    .getAllByRole("radio")
    .find((radio) => radio.firstChild?.textContent === name);
  if (match === undefined) throw new Error(`No quick filter chip ${name}`);
  return match;
}

function heartName(title: string): string {
  return library.actions.favoriteName.replace("{title}", title);
}

function holdBookUpdate(): () => void {
  let release: () => void = () => undefined;
  const settled = new Promise<void>((resolve) => {
    release = () => resolve();
  });
  respondToBookUpdate = async () => {
    await settled;
    return jsonResponse(makeBookView({ isFavorite: false }));
  };
  return () => release();
}

function isToastAction(action: ExternalToast["action"]): action is Action {
  return typeof action === "object" && action !== null && "onClick" in action;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "Content-Type": "application/json" },
    status,
  });
}

function libraryOverview(total: number) {
  return {
    recentlyAdded: [],
    summary: {
      borrowed: 0,
      favorites: 0,
      finished: 0,
      inTransit: 0,
      reading: 0,
      series: 0,
      solo: 0,
      total,
      wantToBuy: 0,
      wantToRead: 0,
    },
    topGenres: [],
    topTags: [],
  };
}

function listRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/books");
}

function mockApi(favoritesSummary: () => Response = () => jsonResponse(FAVORITES_SUMMARY)) {
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "PATCH") return Promise.resolve(respondToBookUpdate());
    const url = new URL(String(input), "http://localhost");
    if (url.pathname === "/api/books/bulk/delete-preview") {
      const { bookIds } = JSON.parse(String(init?.body)) as { bookIds: string[] };
      return Promise.resolve(respondToDeletePreview(bookIds));
    }
    if (url.pathname === "/api/books/bulk/delete") return Promise.resolve(respondToBulkDelete());
    if (init?.method === "DELETE" && url.pathname.startsWith("/api/reading-queue/")) {
      return Promise.resolve(
        jsonResponse({
          count: 0,
          items: [],
          removed: {
            bookId: url.pathname.split("/").at(-1),
            guardVersion: 1,
            previousPosition: 1,
          },
          totalCount: 0,
          totalPagesCount: 0,
        }),
      );
    }
    if (url.pathname === "/api/books/quick-counts")
      return Promise.resolve(jsonResponse(QUICK_COUNTS));
    if (url.pathname === "/api/books/favorites-summary") {
      return Promise.resolve(favoritesSummary());
    }
    if (url.pathname === "/api/books/overview") return Promise.resolve(respondToOverview());
    if (url.pathname === "/api/books") {
      return Promise.resolve(
        jsonResponse({
          items: favoriteBooks,
          page: 1,
          pagesCount: 1,
          pageSize: 24,
          totalCount: favoriteBooks.length,
        }),
      );
    }
    return Promise.resolve(jsonResponse([]));
  });
}

function mutatingRequests(): string[] {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method !== undefined && init.method !== "GET")
    .map(
      ([input, init]) => `${init.method} ${new URL(String(input), "http://localhost").pathname}`,
    );
}

async function offeredUndo(): Promise<HTMLElement> {
  await waitFor(() => expect(toast).toHaveBeenCalledOnce());
  const action = vi.mocked(toast).mock.lastCall?.[1]?.action;
  if (!isToastAction(action)) throw new Error("the unfavorite toast offers no undo");
  const view = renderWithProviders(
    <button onClick={action.onClick} type="button">
      {action.label}
    </button>,
  );
  return within(view.container).getByRole("button", { name: messages.favorites.remove.undo });
}

function quickCountRequests(): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(String(input), "http://localhost"))
    .filter((url) => url.pathname === "/api/books/quick-counts");
}

function removeFilterName(label: string): string {
  return filterCopy.removeFilter.replace("{label}", label);
}

function renderFavorites(searchParams = "") {
  return renderWithProviders(
    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
      <FavoritesView />
    </NuqsTestingAdapter>,
  );
}

beforeEach(() => {
  respondToBookUpdate = () => jsonResponse(makeBookView({ isFavorite: false }));
  respondToBulkDelete = () => jsonResponse({ message: "unexpected bulk delete" }, 500);
  respondToDeletePreview = () => jsonResponse({ message: "unexpected delete preview" }, 500);
  favoriteBooks = [makeBookView({ isFavorite: true, title: FAVORITE_TITLE })];
  libraryTotal = 3;
  respondToOverview = () => jsonResponse(libraryOverview(libraryTotal));
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("FavoritesView quick filter counts", () => {
  it("counts the chips over the favorite books and keeps the summary cards on the summary", async () => {
    mockApi();
    renderFavorites();

    await waitFor(() => expect(within(chip("Усі")).getByText("6")).toBeInTheDocument());
    expect(within(chip("Читаю")).getByText("3")).toBeInTheDocument();
    expect(screen.getAllByText("47").length).toBeGreaterThan(0);
    expect(screen.getAllByText("22").length).toBeGreaterThan(0);

    const [request] = quickCountRequests();
    expect(request?.searchParams.get("scope")).toBe("favorites");
    expect(request?.searchParams.has("isFavorite")).toBe(false);
  });

  it("keeps the selected chip out of the quick-counts request", async () => {
    mockApi();
    renderFavorites();
    await waitFor(() => expect(within(chip("Усі")).getByText("6")).toBeInTheDocument());

    await userEvent.click(chip("Завершено"));
    await waitFor(() => expect(chip("Завершено")).toHaveAttribute("data-state", "on"));

    for (const url of quickCountRequests()) {
      expect(url.searchParams.has("status")).toBe(false);
      expect(url.searchParams.get("scope")).toBe("favorites");
    }
  });
});

describe("FavoritesView summary error", () => {
  it("shows the summary error card instead of zero counts when the favorites summary fails to load", async () => {
    mockApi(() => jsonResponse({ message: "boom" }, 500));
    renderFavorites();

    const { summaryError } = messages.common;
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(summaryError.title);
    expect(within(alert).getByRole("button", { name: summaryError.retry })).toBeInTheDocument();
    expect(screen.queryByText(messages.favorites.summary.total)).not.toBeInTheDocument();
  });

  it("keeps the last summary values with one refresh notice when the summary refetch fails", async () => {
    let summaryFails = false;
    mockApi(() =>
      summaryFails ? jsonResponse({ message: "boom" }, 500) : jsonResponse(FAVORITES_SUMMARY),
    );
    const { queryClient } = renderFavorites();
    await waitFor(() => expect(screen.getAllByText("47").length).toBeGreaterThan(0));

    summaryFails = true;
    await act(() => queryClient.invalidateQueries({ queryKey: bookKeys.favoritesSummary }));

    expect(await screen.findByText(messages.common.refetchError)).toBeInTheDocument();
    expect(screen.getAllByText(messages.common.refetchError)).toHaveLength(1);
    expect(screen.getAllByText("47").length).toBeGreaterThan(0);
    expect(screen.queryByText(messages.common.summaryError.title)).not.toBeInTheDocument();
  });
});

describe("FavoritesView inverted range", () => {
  it("asks to fix an inverted year range instead of showing the loading state", async () => {
    mockApi();
    renderFavorites("?yearMin=2020&yearMax=2000");

    const { invalidRange } = library;
    expect(await screen.findByRole("heading", { name: invalidRange.title })).toBeInTheDocument();
    expect(
      screen.getByText(invalidRange.description.replace("{ranges}", invalidRange.ranges.year)),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Скинути діапазон" })).toBeInTheDocument();
    expect(screen.queryByText(collection.results.loading)).not.toBeInTheDocument();
  });
});

describe("FavoritesView sort", () => {
  it("offers no sort reset while the favorites default order is selected", async () => {
    mockApi();
    renderFavorites();

    const sort = await screen.findByRole("combobox", { name: collection.sort.label });
    expect(sort).toHaveTextContent(library.sort.options.favorite_added_desc);
    expect(screen.queryByRole("button", { name: collection.sort.reset })).not.toBeInTheDocument();
  });

  it("restores the favorites default order from the sort reset", async () => {
    mockApi();
    renderFavorites();
    await userEvent.click(await screen.findByRole("combobox", { name: collection.sort.label }));
    await userEvent.click(
      await screen.findByRole("option", { name: library.sort.options.title_asc }),
    );
    await waitFor(() => expect(listRequests().at(-1)?.searchParams.get("sort")).toBe("title_asc"));

    await userEvent.click(screen.getByRole("button", { name: collection.sort.reset }));

    await waitFor(() =>
      expect(listRequests().at(-1)?.searchParams.get("sort")).toBe("favorite_added_desc"),
    );
    expect(screen.getByRole("combobox", { name: collection.sort.label })).toHaveTextContent(
      library.sort.options.favorite_added_desc,
    );
    expect(screen.queryByRole("button", { name: collection.sort.reset })).not.toBeInTheDocument();
  });

  it("marks the favorites default order as picked in the mobile sort sheet", async () => {
    mockApi();
    renderFavorites();

    await userEvent.click(
      await screen.findByRole("button", { name: new RegExp(`^${collection.sort.label}: `) }),
    );
    const sheet = await screen.findByRole("dialog", { name: collection.sort.sheetTitle });

    expect(
      within(sheet).getByRole("radio", { name: library.sort.mobile.options.favorite_added_desc }),
    ).toBeChecked();
  });
});

describe("FavoritesView forced scope", () => {
  it("shows no favorite chip for a redundant isFavorite in the url", async () => {
    mockApi();
    renderFavorites("?isFavorite=true&format=paper");

    const chips = await screen.findByRole("group", { name: filterCopy.activeLabel });
    const paperChip = removeFilterName(messages.books.format.options.paper);
    const favoriteChip = removeFilterName(library.activeFilters.favorite);

    expect(within(chips).getByRole("button", { name: paperChip })).toBeInTheDocument();
    expect(within(chips).queryByRole("button", { name: favoriteChip })).not.toBeInTheDocument();
  });

  it("commits a one-digit ISBN search and keeps the favorites scope on the request", async () => {
    mockApi();
    renderFavorites();

    const search = await screen.findByRole("textbox", { name: library.search.label });
    await userEvent.type(search, "9");

    await waitFor(() => expect(listRequests().at(-1)?.searchParams.get("q")).toBe("9"));
    expect(listRequests().at(-1)?.searchParams.get("isFavorite")).toBe("true");
  });
});

describe("FavoritesView unfavorite undo", () => {
  it("shows only the error toast when unfavoriting fails", async () => {
    respondToBookUpdate = () => jsonResponse({ message: "Bad request" }, 400);
    mockApi();
    renderFavorites();

    await userEvent.click(await screen.findByRole("button", { name: heartName(FAVORITE_TITLE) }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(library.toast.error));
    expect(toast).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("offers the undo toast once unfavoriting succeeds", async () => {
    mockApi();
    renderFavorites();

    await userEvent.click(await screen.findByRole("button", { name: heartName(FAVORITE_TITLE) }));

    const { remove } = messages.favorites;
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        remove.toast,
        expect.objectContaining({ action: expect.objectContaining({ label: remove.undo }) }),
      ),
    );
  });

  it("sends one change when the heart is clicked twice before the first one settles", async () => {
    const releaseUpdate = holdBookUpdate();
    mockApi();
    renderFavorites();

    await userEvent.dblClick(
      await screen.findByRole("button", { name: heartName(FAVORITE_TITLE) }),
    );
    releaseUpdate();

    await waitFor(() => expect(toast).toHaveBeenCalledOnce());
    expect(bookUpdateBodies()).toEqual([{ isFavorite: false }]);
  });

  it("disables the heart while its change is in flight and frees it once settled", async () => {
    const releaseUpdate = holdBookUpdate();
    mockApi();
    renderFavorites();

    await userEvent.click(await screen.findByRole("button", { name: heartName(FAVORITE_TITLE) }));

    expect(screen.getByRole("button", { name: heartName(FAVORITE_TITLE) })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    releaseUpdate();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: heartName(FAVORITE_TITLE) })).not.toHaveAttribute(
        "aria-disabled",
      ),
    );
  });

  it("restores the favorite with one change when Undo is pressed twice", async () => {
    mockApi();
    renderFavorites();
    await userEvent.click(await screen.findByRole("button", { name: heartName(FAVORITE_TITLE) }));

    const undo = await offeredUndo();
    const releaseUndo = holdBookUpdate();

    await userEvent.dblClick(undo);
    releaseUndo();

    await waitFor(() =>
      expect(screen.getByRole("button", { name: heartName(FAVORITE_TITLE) })).not.toHaveAttribute(
        "aria-disabled",
      ),
    );
    expect(bookUpdateBodies()).toEqual([{ isFavorite: false }, { isFavorite: true }]);
  });

  it("announces nothing more once Undo restores the favorite", async () => {
    mockApi();
    renderFavorites();
    await userEvent.click(await screen.findByRole("button", { name: heartName(FAVORITE_TITLE) }));

    await userEvent.click(await offeredUndo());

    await waitFor(() => expect(bookUpdateBodies()).toHaveLength(2));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: heartName(FAVORITE_TITLE) })).not.toHaveAttribute(
        "aria-disabled",
      ),
    );
    expect(toast).toHaveBeenCalledOnce();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("FavoritesView bulk delete", () => {
  const BULK_BOOKS = [
    { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", title: "Останнє бажання" },
    { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", title: "Меч призначення" },
    { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", title: "Кров ельфів" },
    { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1", title: "Час погорди" },
    { id: "ffffffff-ffff-4fff-8fff-fffffffffff1", title: "Хрещення вогнем" },
  ] as const;
  const BLOCKED_REASONS = new Map<string, string>([
    [BULK_BOOKS[3].id, "active_loan"],
    [BULK_BOOKS[4].id, "active_delivery"],
  ]);
  const THREE_ELIGIBLE = "Видалити 3 книги";

  let previewBlocks: boolean;

  function favoritesOf(count: number): BookView[] {
    return BULK_BOOKS.slice(0, count).map((book) => makeBookView({ ...book, isFavorite: true }));
  }

  function deleted(bookId: string) {
    return {
      bookId,
      deletedAt: "2026-12-19T10:00:00.000Z",
      purgeAt: "2027-01-18T10:00:00.000Z",
      status: "deleted",
    };
  }

  function bulkDeleteIds(): string[] {
    const request = fetchMock.mock.calls.find(
      ([input]) => new URL(String(input), "http://localhost").pathname === "/api/books/bulk/delete",
    );
    if (request === undefined) return [];
    const { bookIds } = JSON.parse(String(request[1]?.body)) as { bookIds: string[] };
    return [...bookIds].sort();
  }

  async function selectAllAndConfirm() {
    mockApi();
    renderFavorites();
    const { bulk } = library;
    await userEvent.click(await screen.findByRole("button", { name: selectionMode.enter }));
    for (const book of favoriteBooks) {
      const name = bulk.selectBook.replace("{title}", book.title);
      await userEvent.click(await screen.findByRole("checkbox", { name }));
    }
    const bulkBar = screen.getByRole("region", { name: selectionMode.region });
    await userEvent.click(within(bulkBar).getByRole("button", { name: selectionMode.more }));
    await userEvent.click(await screen.findByRole("menuitem", { name: bulk.delete }));
    const confirmation = await screen.findByRole("alertdialog");
    const confirm = await within(confirmation).findByRole("button", { name: THREE_ELIGIBLE });
    await waitFor(() => expect(confirm).toBeEnabled());
    await userEvent.click(confirm);
    return { bulkBar, confirmation };
  }

  beforeEach(() => {
    previewBlocks = false;
    respondToDeletePreview = (bookIds) =>
      jsonResponse({
        items: bookIds.map((bookId) => {
          const reason = previewBlocks ? BLOCKED_REASONS.get(bookId) : undefined;
          return reason === undefined
            ? { bookId, status: "eligible" }
            : { bookId, reasons: [reason], status: "blocked" };
        }),
      });
  });

  it("sends only the eligible books and reports the blocked ones with their reasons", async () => {
    favoriteBooks = favoritesOf(5);
    previewBlocks = true;
    respondToBulkDelete = () =>
      jsonResponse({ affected: 3, items: BULK_BOOKS.slice(0, 3).map((book) => deleted(book.id)) });

    await selectAllAndConfirm();

    await waitFor(() =>
      expect(bulkDeleteIds()).toEqual(BULK_BOOKS.slice(0, 3).map((book) => book.id)),
    );
    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        "Видалено 3 з 5 книг",
        expect.objectContaining({
          description: "2 книги не видалено: активна позика і активна доставка.",
        }),
      ),
    );
  });

  it("keeps the blocked books selected after the eligible ones are deleted", async () => {
    favoriteBooks = favoritesOf(5);
    previewBlocks = true;
    respondToBulkDelete = () =>
      jsonResponse({ affected: 3, items: BULK_BOOKS.slice(0, 3).map((book) => deleted(book.id)) });

    const { bulkBar } = await selectAllAndConfirm();

    expect(await within(bulkBar).findByText("Вибрано книг: 2")).toBeInTheDocument();
  });

  it("drops deleted and already trashed books from the selection but keeps a blocked one", async () => {
    favoriteBooks = favoritesOf(3);
    respondToBulkDelete = () =>
      jsonResponse({
        affected: 1,
        items: [
          deleted(BULK_BOOKS[0].id),
          { bookId: BULK_BOOKS[1].id, status: "already_trashed" },
          { bookId: BULK_BOOKS[2].id, reasons: ["active_loan"], status: "blocked" },
        ],
      });

    const { bulkBar } = await selectAllAndConfirm();

    expect(await within(bulkBar).findByText("Вибрано книг: 1")).toBeInTheDocument();
  });

  it("keeps the dialog and the whole selection with an inline error when the server rejects the delete", async () => {
    favoriteBooks = favoritesOf(3);
    respondToBulkDelete = () => jsonResponse({ message: "Rejected" }, 422);

    const { bulkBar, confirmation } = await selectAllAndConfirm();

    expect(
      await within(confirmation).findByText(messages.books.deleteConfirm.bulk.error),
    ).toBeInTheDocument();
    expect(within(bulkBar).getByText("Вибрано книг: 3")).toBeInTheDocument();
  });

  it("reports an unknown outcome and keeps the selection when the delete answers 500", async () => {
    favoriteBooks = favoritesOf(3);
    respondToBulkDelete = () => jsonResponse({ message: "boom" }, 500);

    const { bulkBar } = await selectAllAndConfirm();

    await waitFor(() =>
      expect(toast.warning).toHaveBeenCalledWith(
        messages.common.bulkSelection.result.unconfirmedTitle,
        expect.objectContaining({
          description: "Не підтверджено: 3",
          duration: Number.POSITIVE_INFINITY,
        }),
      ),
    );
    expect(within(bulkBar).getByText("Вибрано книг: 3")).toBeInTheDocument();
  });
});

describe("FavoritesView remove from queue", () => {
  it("takes a queued favorite out of the queue through the queue endpoint", async () => {
    const queuedBookId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
    favoriteBooks = [
      makeBookView({
        id: queuedBookId,
        isFavorite: true,
        isInReadingQueue: true,
        readingStatus: "want_to_read",
      }),
    ];
    mockApi();
    renderFavorites();

    await userEvent.click(await screen.findByRole("button", { name: library.menu }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: library.actions.removeFromQueue }),
    );

    await waitFor(() =>
      expect(mutatingRequests()).toEqual([`DELETE /api/reading-queue/${queuedBookId}`]),
    );
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        messages.readingQueue.remove.toast,
        expect.anything(),
      ),
    );
  });

  it("asks for confirmation before taking a prioritized favorite out of the queue", async () => {
    favoriteBooks = [
      makeBookView({
        id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        isFavorite: true,
        isInReadingQueue: true,
        queuePriority: "high",
        readingStatus: "want_to_read",
      }),
    ];
    mockApi();
    renderFavorites();

    await userEvent.click(await screen.findByRole("button", { name: library.menu }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: library.actions.removeFromQueue }),
    );

    expect(
      await screen.findByRole("alertdialog", { name: messages.readingQueue.remove.confirm.title }),
    ).toBeInTheDocument();
    expect(mutatingRequests()).toEqual([]);
  });
});

describe("FavoritesView empty base", () => {
  const { empty } = messages.favorites;

  function mockEmptyFavorites(total: number) {
    favoriteBooks = [];
    libraryTotal = total;
    mockApi(() => jsonResponse(EMPTY_FAVORITES_SUMMARY));
  }

  it("opens the create form from the empty favorites of an account without books", async () => {
    mockEmptyFavorites(0);
    renderFavorites();
    await screen.findByRole("heading", { name: empty.noBooks.title });

    await userEvent.click(screen.getByRole("button", { name: messages.books.firstBook.cta }));

    expect(routerPush).toHaveBeenCalledWith("/books/new");
  });

  it("hides the summary cards while there are no favorites", async () => {
    mockEmptyFavorites(0);
    renderFavorites();
    await screen.findByRole("heading", { name: empty.noBooks.title });

    expect(screen.queryByText(messages.favorites.summary.total)).not.toBeInTheDocument();
  });

  it("leads to all books when the library has books but none is a favorite", async () => {
    mockEmptyFavorites(4);
    renderFavorites();
    await screen.findByRole("heading", { name: empty.title });

    await userEvent.click(screen.getByRole("button", { name: empty.cta }));

    expect(routerPush).toHaveBeenCalledWith("/books");
  });

  it("explains how the heart adds a book to favorites when the library has books", async () => {
    mockEmptyFavorites(4);
    renderFavorites();
    await screen.findByRole("heading", { name: empty.title });

    expect(screen.getByText(empty.description)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: messages.books.firstBook.cta }),
    ).not.toBeInTheDocument();
  });

  it("shows the retryable error instead of the empty favorites when the library check fails", async () => {
    mockEmptyFavorites(4);
    respondToOverview = () => jsonResponse({ message: "boom" }, 500);
    renderFavorites();

    const alert = await screen.findByRole("alert");

    expect(within(alert).getByText(library.error.title)).toBeInTheDocument();
    expect(within(alert).getByRole("button", { name: library.error.retry })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: empty.title })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: empty.noBooks.title })).not.toBeInTheDocument();
  });

  it("asks for the library again from the failed check and shows the empty favorites once it answers", async () => {
    let overviewRequests = 0;
    mockEmptyFavorites(4);
    respondToOverview = () => {
      overviewRequests += 1;
      return overviewRequests === 1
        ? jsonResponse({ message: "boom" }, 500)
        : jsonResponse(libraryOverview(libraryTotal));
    };
    renderFavorites();

    const alert = await screen.findByRole("alert");
    await userEvent.click(within(alert).getByRole("button", { name: library.error.retry }));

    expect(await screen.findByRole("heading", { name: empty.title })).toBeInTheDocument();
    expect(overviewRequests).toBe(2);
  });
});
