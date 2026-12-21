import type { ReadingQueueView } from "@app/shared";
import type { QueryKey } from "@tanstack/react-query";

import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

import { wishlistKeys } from "@/features/books-to-buy/api/wishlist-keys";
import { relationshipKeys } from "@/features/character-relationships/api/relationship-keys";
import { characterKeys } from "@/features/characters/api/character-keys";
import { deliveryKeys } from "@/features/delivery/api/delivery-keys";
import { listKeys } from "@/features/lists/api/list-keys";
import { loanKeys } from "@/features/loans/api/loan-keys";
import { notesKeys } from "@/features/notes/api/notes-keys";
import { quoteKeys } from "@/features/quotes/api/quote-keys";
import { goalKeys } from "@/features/reading-goals/api/goal-keys";
import { seriesKeys } from "@/features/series/api/series-keys";
import { statisticsKeys } from "@/features/statistics/api/statistics-keys";
import { tagsKeys } from "@/features/tags/api/tags-keys";
import { timelineKeys } from "@/features/timeline/api/timeline-keys";
import {
  cacheStatuses,
  seededClient,
  staleFlags,
  stalledQuery,
  watchedQuery,
} from "@/test-query-cache";

import { makeBookDetailsView, makeBookView } from "../components/book-details.fixtures";
import { bookChangeEffects } from "./book-change-effects";
import { bookKeys, matchesBookDetail } from "./book-keys";

const KEYS = {
  bookDetail: ["/api/books", "detail", "book-1"],
  bookList: ["/api/books", "list", { page: 1 }],
  characterSuggestions: characterKeys.suggestions("book-1", { q: "" }),
  deliverySummary: deliveryKeys.inTransit.summary,
  filteredQueue: ["/api/reading-queue", { author: ["author-1"] }],
  homeReading: ["/api/home/reading"],
  listDetail: ["/api/lists", "detail", "list-1"],
  listIndex: ["/api/lists", "list", { page: 1 }],
  loansSummary: loanKeys.summary,
  notes: ["/api/notes", "archive", "books", "list", { pageSize: 20 }],
  queue: ["/api/reading-queue"],
  queueSummary: ["/api/reading-queue/summary"],
  readingHistory: bookKeys.readingHistory("book-1", { page: 1 }),
  relationshipRoster: relationshipKeys.roster({ bookId: "book-1", sort: "name", term: "" }),
  seriesSearch: seriesKeys.search({ authorIds: [], search: "x" }),
  statisticsOverview: statisticsKeys.overview({ year: 2026 }),
  unrelated: ["/api/changelog", "x"],
  wishlist: wishlistKeys.root,
} as const satisfies Record<string, QueryKey>;

const DEDICATION_SAVE = {
  book: makeBookView({ isFavoriteDedication: true }),
  cachedDetail: makeBookDetailsView({ notesCount: 3, quotesCount: 2 }),
};

const STALE_QUEUE: ReadingQueueView = { count: 3, items: [], totalCount: 3, totalPagesCount: 1 };

const FRESH_QUEUE: ReadingQueueView = { count: 2, items: [], totalCount: 2, totalPagesCount: 1 };

describe("bookChangeEffects", () => {
  it("refreshes the queue summary and the custom lists after books join the queue", async () => {
    const keys = [KEYS.queueSummary, KEYS.listDetail, KEYS.unrelated];
    const client = seededClient(keys);

    await bookChangeEffects.readingQueueChanged(client, { change: "queueChanged" });

    expect(staleFlags(client, keys)).toEqual([true, true, false]);
  });

  it("refreshes the explore summaries of every character after books are deleted", async () => {
    const keys = [characterKeys.exploreSummary("char-1"), KEYS.unrelated];
    const client = seededClient(keys);

    await bookChangeEffects.booksRemoved(client, ["book-1"]);

    expect(staleFlags(client, keys)).toEqual([true, false]);
  });

  it("refreshes the character group filter counts after books are deleted or restored", async () => {
    const keys = [characterKeys.groupOptions({ pageSize: 100 }), KEYS.unrelated];
    const removedClient = seededClient(keys);
    const restoredClient = seededClient(keys);

    await bookChangeEffects.booksRemoved(removedClient, ["book-1"]);
    await bookChangeEffects.booksChanged(restoredClient, { changes: ["restored"] });

    expect(staleFlags(removedClient, keys)).toEqual([true, false]);
    expect(staleFlags(restoredClient, keys)).toEqual([true, false]);
  });

  it("refreshes the custom lists after books are deleted", async () => {
    const keys = [KEYS.listDetail, KEYS.listIndex, KEYS.unrelated];
    const client = seededClient(keys);

    await bookChangeEffects.booksRemoved(client, ["book-1"]);

    expect(staleFlags(client, keys)).toEqual([true, true, false]);
  });

  it("writes the returned queue to the unfiltered queue and keeps it fresh", async () => {
    const client = new QueryClient();
    client.setQueryData(KEYS.queue, STALE_QUEUE);

    await bookChangeEffects.readingQueueChanged(client, {
      change: "queueChanged",
      view: FRESH_QUEUE,
    });

    expect(client.getQueryData(KEYS.queue)).toEqual(FRESH_QUEUE);
    expect(staleFlags(client, [KEYS.queue])).toEqual([false]);
  });

  it("refreshes a filtered queue instead of overwriting it with the unfiltered one", async () => {
    const client = new QueryClient();
    client.setQueryData(KEYS.filteredQueue, STALE_QUEUE);

    await bookChangeEffects.readingQueueChanged(client, {
      change: "queueChanged",
      view: FRESH_QUEUE,
    });

    expect(client.getQueryData(KEYS.filteredQueue)).toEqual(STALE_QUEUE);
    expect(staleFlags(client, [KEYS.filteredQueue])).toEqual([true]);
  });

  it("leaves a kept key fresh while the rest of its family goes stale", async () => {
    const keys = [KEYS.bookDetail, KEYS.bookList];
    const client = seededClient(keys);

    await bookChangeEffects.booksChanged(client, {
      changes: ["statusChanged"],
      keep: [matchesBookDetail("book-1")],
    });

    expect(staleFlags(client, keys)).toEqual([false, true]);
  });

  it("refetches a watched book once for a change that touches it through several events", async () => {
    const fetchDetail = vi.fn(() => Promise.resolve({ id: "book-1" }));
    const client = new QueryClient();
    await client.prefetchQuery({ queryFn: fetchDetail, queryKey: KEYS.bookDetail });
    const observer = new QueryObserver(client, {
      queryFn: fetchDetail,
      queryKey: KEYS.bookDetail,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);
    fetchDetail.mockClear();

    await bookChangeEffects.booksChanged(client, {
      changes: ["statusChanged", "listed", "favorited"],
    });
    unsubscribe();

    expect(fetchDetail).toHaveBeenCalledTimes(1);
  });

  it.each([
    { key: KEYS.readingHistory, view: "reading history" },
    { key: KEYS.characterSuggestions, view: "character suggestions" },
    { key: KEYS.relationshipRoster, view: "relationship roster" },
  ])("retires the watched $view of a deleted book without refetching it", async ({ key }) => {
    const client = new QueryClient();
    const watched = await watchedQuery(client, key);

    await bookChangeEffects.booksRemoved(client, ["book-1"]);
    watched.unsubscribe();

    expect(watched.queryFn).toHaveBeenCalledTimes(1);
    expect(staleFlags(client, [key])).toEqual([true]);
  });

  it("refreshes the series search after a series change", async () => {
    const keys = [KEYS.seriesSearch, KEYS.unrelated];
    const client = seededClient(keys);

    await bookChangeEffects.booksChanged(client, { changes: ["seriesChanged"] });

    expect(staleFlags(client, keys)).toEqual([true, false]);
  });

  it.each(["created", "edited", "restored"] as const)(
    "refreshes the author suggestions after a book is %s",
    async (change) => {
      const keys = [["/api/authors", { q: "Сапк" }], KEYS.unrelated];
      const client = seededClient(keys);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(staleFlags(client, keys)).toEqual([true, false]);
    },
  );

  it("does not let a first load that began before the change fill the cache", async () => {
    const client = new QueryClient();
    let answerOldRead: (value: object) => void = () => undefined;
    const queryFn = vi
      .fn<() => Promise<object>>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answerOldRead = resolve;
          }),
      )
      .mockResolvedValue({ version: "new" });
    const observer = new QueryObserver(client, { queryFn, queryKey: KEYS.bookList });
    const unsubscribe = observer.subscribe(() => undefined);

    await bookChangeEffects.booksChanged(client, { changes: ["edited"] });
    answerOldRead({ version: "old" });

    await vi.waitFor(() => expect(client.getQueryData(KEYS.bookList)).toEqual({ version: "new" }));
    unsubscribe();
  });

  it("leaves a read that somebody is waiting for running", async () => {
    const client = new QueryClient();
    let answer: (value: object) => void = () => undefined;
    const reading = client.fetchQuery({
      queryFn: () =>
        new Promise<object>((resolve) => {
          answer = resolve;
        }),
      queryKey: KEYS.bookDetail,
    });

    await bookChangeEffects.booksChanged(client, { changes: ["thumbnailReady"] });
    answer({ title: "Dune" });

    await expect(reading).resolves.toEqual({ title: "Dune" });
  });

  it("refreshes loans and deliveries after a book is created", async () => {
    const keys = [KEYS.loansSummary, KEYS.deliverySummary, KEYS.unrelated];
    const client = seededClient(keys);

    await bookChangeEffects.booksChanged(client, { changes: ["created"] });

    expect(staleFlags(client, keys)).toEqual([true, true, false]);
  });

  it("refreshes loans and notes after a book is removed", async () => {
    const keys = [KEYS.loansSummary, KEYS.notes, KEYS.unrelated];
    const client = seededClient(keys);

    await bookChangeEffects.booksChanged(client, { changes: ["removed"] });

    expect(staleFlags(client, keys)).toEqual([true, true, false]);
  });

  it.each(["listEdited", "listDuplicated"] as const)(
    "%s refreshes the books, the lists and their summary and leaves statistics alone",
    async (change) => {
      const keys = [KEYS.bookList, KEYS.listDetail, listKeys.summary, KEYS.statisticsOverview];
      const client = seededClient(keys);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(staleFlags(client, keys)).toEqual([true, true, true, false]);
    },
  );

  it.each(["edited", "removed", "restored"] as const)(
    "%s refreshes the loan and quote cards that show the book",
    async (change) => {
      const keys = [KEYS.loansSummary, quoteKeys.overview, KEYS.unrelated];
      const client = seededClient(keys);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(staleFlags(client, keys)).toEqual([true, true, false]);
    },
  );

  it.each(["seriesChanged", "seriesRemoved", "seriesRestored"] as const)(
    "%s refreshes the series notes and leaves the book notes and quotes fresh",
    async (change) => {
      const keys = [
        notesKeys.archivePart("series", "overview"),
        notesKeys.bySeries("series-1"),
        KEYS.notes,
        quoteKeys.overview,
      ];
      const client = seededClient(keys);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(staleFlags(client, keys)).toEqual([true, true, false, false]);
    },
  );

  it("seriesCreated refreshes series and statistics and nothing a new series cannot affect", async () => {
    const keys = [
      KEYS.seriesSearch,
      KEYS.statisticsOverview,
      KEYS.bookList,
      KEYS.queue,
      KEYS.listDetail,
      KEYS.relationshipRoster,
      KEYS.unrelated,
    ];
    const client = seededClient(keys);

    await bookChangeEffects.booksChanged(client, { changes: ["seriesCreated"] });

    expect(staleFlags(client, keys)).toEqual([true, true, false, false, false, false, false]);
  });

  it.each(["statusChanged", "queueChanged", "loanChanged", "listEdited"] as const)(
    "%s refreshes the home reading view",
    async (change) => {
      const keys = [KEYS.homeReading, KEYS.unrelated];
      const client = seededClient(keys);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(staleFlags(client, keys)).toEqual([true, false]);
    },
  );

  it("seriesCreated leaves the home reading view fresh", async () => {
    const keys = [KEYS.homeReading, KEYS.seriesSearch];
    const client = seededClient(keys);

    await bookChangeEffects.booksChanged(client, { changes: ["seriesCreated"] });

    expect(staleFlags(client, keys)).toEqual([false, true]);
  });

  it("writes a saved book into its cached detail and keeps the note and quote counts", async () => {
    const { book, cachedDetail } = DEDICATION_SAVE;
    const client = new QueryClient();
    client.setQueryData(bookKeys.detail(book.id), cachedDetail);

    await bookChangeEffects.bookSaved(client, { book, change: "dedicationFavorited" });

    expect(client.getQueryData(bookKeys.detail(book.id))).toEqual(
      makeBookDetailsView({ isFavoriteDedication: true, notesCount: 3, quotesCount: 2 }),
    );
  });

  it("refreshes the book lists and the written detail after a dedication is favorited", async () => {
    const { book, cachedDetail } = DEDICATION_SAVE;
    const client = seededClient([KEYS.bookList]);
    client.setQueryData(bookKeys.detail(book.id), cachedDetail);

    await bookChangeEffects.bookSaved(client, { book, change: "dedicationFavorited" });

    expect(staleFlags(client, [bookKeys.detail(book.id), KEYS.bookList])).toEqual([true, true]);
  });

  it("does not put a saved book over a cached detail that is already outdated", async () => {
    const { book, cachedDetail } = DEDICATION_SAVE;
    const client = new QueryClient();
    client.setQueryData(bookKeys.detail(book.id), cachedDetail);
    await client.invalidateQueries({ queryKey: bookKeys.detail(book.id) });

    await bookChangeEffects.bookSaved(client, { book, change: "dedicationFavorited" });

    expect(client.getQueryData(bookKeys.detail(book.id))).toEqual(cachedDetail);
    expect(staleFlags(client, [bookKeys.detail(book.id)])).toEqual([true]);
  });

  it("does not write a partial detail for a book with no cached detail", async () => {
    const { book } = DEDICATION_SAVE;
    const client = seededClient([KEYS.bookList]);

    await bookChangeEffects.bookSaved(client, { book, change: "dedicationFavorited" });

    expect(client.getQueryData(bookKeys.detail(book.id))).toBeUndefined();
    expect(staleFlags(client, [KEYS.bookList])).toEqual([true]);
  });

  it("refreshes the wishlist and the books but leaves series and statistics fresh when the wishlist is outdated", async () => {
    const keys = [
      KEYS.wishlist,
      KEYS.bookList,
      bookKeys.detail("book-1"),
      KEYS.seriesSearch,
      KEYS.statisticsOverview,
    ];
    const client = seededClient(keys);

    await bookChangeEffects.booksChanged(client, { changes: ["wishlistOutdated"] });

    expect(staleFlags(client, keys)).toEqual([true, true, true, false, false]);
  });
});

describe("bookChangeEffects character notes and facts", () => {
  const CHARACTER_VIEW_KEYS = [
    notesKeys.characterPreview({ contextCharacterId: "char-1" }),
    notesKeys.archiveList({
      contextCharacterId: "char-1",
      filter: "all",
      pageSize: 20,
      scope: "books",
      sort: "newest",
    }),
    characterKeys.factsAggregate("char-2", { bookId: null, q: "" }),
    KEYS.unrelated,
  ] as const satisfies readonly QueryKey[];

  const STALE = {
    factsOnly: [false, false, true, false],
    none: [false, false, false, false],
    notesAndFacts: [true, true, true, false],
  };

  it.each(["edited", "removed"] as const)(
    "%s refreshes the character's notes and facts",
    async (change) => {
      const client = seededClient(CHARACTER_VIEW_KEYS);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(staleFlags(client, CHARACTER_VIEW_KEYS)).toEqual(STALE.notesAndFacts);
    },
  );

  it.each(["edited", "removed", "seriesChanged", "statusChanged"] as const)(
    "%s keeps the character's notes and facts on screen",
    async (change) => {
      const client = seededClient(CHARACTER_VIEW_KEYS);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(CHARACTER_VIEW_KEYS.map((key) => client.getQueryData(key))).toEqual([{}, {}, {}, {}]);
    },
  );

  it.each(["statusChanged", "queueChanged", "created"] as const)(
    "%s leaves the character's notes and facts fresh",
    async (change) => {
      const client = seededClient(CHARACTER_VIEW_KEYS);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(staleFlags(client, CHARACTER_VIEW_KEYS)).toEqual(STALE.none);
    },
  );

  it("seriesChanged refreshes the character's facts and leaves the notes fresh", async () => {
    const client = seededClient(CHARACTER_VIEW_KEYS);

    await bookChangeEffects.booksChanged(client, { changes: ["seriesChanged"] });

    expect(staleFlags(client, CHARACTER_VIEW_KEYS)).toEqual(STALE.factsOnly);
  });

  it("seriesOrderChanged leaves the character's notes and facts fresh and on screen", async () => {
    const client = seededClient(CHARACTER_VIEW_KEYS);

    await bookChangeEffects.seriesOrderChanged(client);

    expect(staleFlags(client, CHARACTER_VIEW_KEYS)).toEqual(STALE.none);
    expect(CHARACTER_VIEW_KEYS.map((key) => client.getQueryData(key))).toEqual([{}, {}, {}, {}]);
  });
});

describe("bookChangeEffects.listRemoved", () => {
  const DELETED_LIST_VIEWS = [
    listKeys.detail("list-1"),
    listKeys.overview("list-1"),
    listKeys.facets("list-1"),
    listKeys.related("list-1"),
    goalKeys.forList("list-1"),
  ] as const satisfies readonly QueryKey[];

  const LISTED_VIEWS = [
    listKeys.detail("list-2"),
    KEYS.listIndex,
    goalKeys.overview,
    KEYS.bookList,
    KEYS.homeReading,
    KEYS.statisticsOverview,
  ] as const satisfies readonly QueryKey[];

  it("drops the unwatched views of the deleted list", async () => {
    const client = seededClient(DELETED_LIST_VIEWS);

    await bookChangeEffects.listRemoved(client, "list-1");

    expect(cacheStatuses(client, DELETED_LIST_VIEWS)).toEqual([
      "removed",
      "removed",
      "removed",
      "removed",
      "removed",
    ]);
  });

  it("marks the other lists, the goals summary, the books, home and statistics stale", async () => {
    const client = seededClient([...LISTED_VIEWS, KEYS.queue, KEYS.unrelated]);

    await bookChangeEffects.listRemoved(client, "list-1");

    expect(cacheStatuses(client, LISTED_VIEWS)).toEqual([
      "stale",
      "stale",
      "stale",
      "stale",
      "stale",
      "stale",
    ]);
    expect(cacheStatuses(client, [KEYS.queue, KEYS.unrelated])).toEqual(["fresh", "fresh"]);
  });

  it.each([
    { key: listKeys.detail("list-1"), view: "list detail" },
    { key: listKeys.overview("list-1"), view: "list overview" },
    { key: listKeys.facets("list-1"), view: "list facets" },
    { key: listKeys.related("list-1"), view: "related lists" },
    { key: goalKeys.forList("list-1"), view: "goal of the list" },
  ])("retires the watched $view of the deleted list without refetching it", async ({ key }) => {
    const client = new QueryClient();
    const watched = await watchedQuery(client, key);

    await bookChangeEffects.listRemoved(client, "list-1");
    watched.unsubscribe();

    expect(watched.queryFn).toHaveBeenCalledTimes(1);
    expect(staleFlags(client, [key])).toEqual([true]);
  });

  it("does not ask for the deletion preview of the deleted list again", async () => {
    const client = new QueryClient();
    const watched = await watchedQuery(client, listKeys.deletionPreview("list-1"));

    await bookChangeEffects.listRemoved(client, "list-1");
    watched.unsubscribe();

    expect(watched.queryFn).toHaveBeenCalledTimes(1);
  });

  it("refetches a watched list index after a list is deleted", async () => {
    const client = new QueryClient();
    const watched = await watchedQuery(client, KEYS.listIndex);

    await bookChangeEffects.listRemoved(client, "list-1");
    watched.unsubscribe();

    expect(watched.queryFn).toHaveBeenCalledTimes(2);
  });
});

describe("bookChangeEffects when the books behind a story context change", () => {
  const CONTEXT_KEYS = [
    characterKeys.bookSummary("book-2", { contextBookId: "book-2" }),
    relationshipKeys.graphScope,
    relationshipKeys.workspaceScope,
    seriesKeys.charactersScope("series-1"),
    seriesKeys.defaultReadingContext("series-1"),
  ] as const satisfies readonly QueryKey[];

  it.each([
    "created",
    "removed",
    "restored",
    "seriesPlacementChanged",
    "seriesRemoved",
    "seriesRestored",
  ] as const)(
    "%s takes the old rows, counts and graph away before the new answer arrives",
    (change) => {
      const client = seededClient([KEYS.unrelated]);
      const reads = CONTEXT_KEYS.map((key) => stalledQuery(client, key));

      void bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(CONTEXT_KEYS.map((key) => client.getQueryData(key))).toEqual(
        CONTEXT_KEYS.map(() => undefined),
      );
      expect(reads.map(({ queryFn }) => queryFn.mock.calls.length)).toEqual(
        CONTEXT_KEYS.map(() => 1),
      );
      expect(client.getQueryData(KEYS.unrelated)).toEqual({});
    },
  );

  it.each(["seriesChanged", "statusChanged", "favorited"] as const)(
    "%s keeps them on screen",
    async (change) => {
      const client = seededClient(CONTEXT_KEYS);

      await bookChangeEffects.booksChanged(client, { changes: [change] });

      expect(CONTEXT_KEYS.map((key) => client.getQueryData(key))).toEqual(
        CONTEXT_KEYS.map(() => ({})),
      );
    },
  );

  it("never asks again for the characters of a deleted series", async () => {
    const client = new QueryClient();
    const cast = await watchedQuery(client, seriesKeys.charactersScope("series-1"));

    await bookChangeEffects.seriesRemoved(client, "series-1");

    expect(cast.queryFn).toHaveBeenCalledTimes(1);
  });
});

describe("bookChangeEffects when the reading position changes", () => {
  const RESET_KEYS = [
    characterKeys.suggestions("book-1", { q: "" }),
    seriesKeys.charactersScope("series-1"),
    timelineKeys.summary("book-1"),
    quoteKeys.overview,
    tagsKeys.summary,
    notesKeys.bookOverview(),
    notesKeys.characterPreview({ contextCharacterId: "char-1" }),
    notesKeys.archiveList({
      contextCharacterId: "char-1",
      filter: "all",
      pageSize: 20,
      scope: "books",
      sort: "newest",
    }),
  ] as const satisfies readonly QueryKey[];

  const KEPT_KEYS = [
    notesKeys.archiveList({ filter: "all", pageSize: 20, scope: "books", sort: "newest" }),
    notesKeys.archiveList({
      contextBookId: "book-1",
      contextCharacterId: "char-1",
      filter: "all",
      pageSize: 20,
      scope: "books",
      sort: "newest",
    }),
    quoteKeys.list({ filter: "all", pageSize: 12, sort: "newest" }),
    KEYS.bookList,
    KEYS.unrelated,
  ] as const satisfies readonly QueryKey[];

  it("drops every view whose story context follows reading progress", async () => {
    const client = seededClient([...RESET_KEYS, ...KEPT_KEYS]);

    await bookChangeEffects.booksChanged(client, { changes: ["readingChanged"] });

    expect(RESET_KEYS.map((key) => client.getQueryData(key))).toEqual(
      RESET_KEYS.map(() => undefined),
    );
  });

  it("keeps the archives and lists that do not depend on reading progress", async () => {
    const client = seededClient([...RESET_KEYS, ...KEPT_KEYS]);

    await bookChangeEffects.booksChanged(client, { changes: ["readingChanged"] });

    expect(KEPT_KEYS.map((key) => client.getQueryData(key))).toEqual(KEPT_KEYS.map(() => ({})));
  });
});
