import type { CreateQuoteInput, QuotesQuery } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { MediaService } from "../../media/index.js";
import type { UserSettingsContextService } from "../../profile/index.js";
import type {
  OwnedBook,
  QuoteFilterCounts,
  QuoteWithBook,
} from "../infrastructure/quotes.repository.js";
import type { QuotesRepository } from "../infrastructure/quotes.repository.js";
import type { QuoteCreateIntentService } from "./quote-create-intent.service.js";
import type { QuoteLifecycleService } from "./quote-lifecycle.service.js";

import { BadRequestError, NotFoundError } from "../../../core/exceptions/errors.js";
import { QuotesService } from "./quotes.service.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const BOOK_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_BOOK_ID = "33333333-3333-4333-8333-333333333333";
const AUTHOR_ID = "44444444-4444-4444-8444-444444444444";
const QUOTE_ID = "33333333-3333-4333-8333-333333333333";
const NOW = new Date("2026-05-01T10:00:00.000Z");

function book(overrides: Partial<QuoteWithBook["book"]> = {}): QuoteWithBook["book"] {
  return {
    ageCategory: "not_specified",
    coverMedia: null,
    coverMediaId: null,
    createdAt: NOW,
    dedication: null,
    deletedAt: null,
    description: null,
    favoriteAddedAt: null,
    firstAuthorName: "Frank Herbert",
    formats: [],
    genres: [],
    id: BOOK_ID,
    illustrator: null,
    isbn: null,
    isFavorite: false,
    isFavoriteDedication: false,
    language: "ukrainian",
    originalTitle: null,
    ownershipStatus: "none",
    pagesCount: null,
    pagesCountUnavailable: false,
    partNumber: null,
    publicationYear: null,
    publisherId: null,
    purgeAt: null,
    queueGeneration: 0,
    queuePosition: null,
    queuePriority: null,
    queuePriorityReason: null,
    queuePriorityReasonCustomText: null,
    queuePriorityTargetDate: null,
    readingStatus: "not_started",
    seriesId: null,
    storeLinksGeneration: 0,
    title: "Dune",
    translator: null,
    updatedAt: NOW,
    userId: USER_ID,
    wishlistAddedAt: null,
    ...overrides,
  };
}

function buildService(): {
  createIntentService: { createOnce: ReturnType<typeof vi.fn> };
  lifecycleService: { softDelete: ReturnType<typeof vi.fn> };
  mediaService: { buildViewOrNull: ReturnType<typeof vi.fn> };
  repository: {
    authorQuoteLinks: ReturnType<typeof vi.fn>;
    bookQuoteCounts: ReturnType<typeof vi.fn>;
    count: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    filterCounts: ReturnType<typeof vi.fn>;
    findOwnedBook: ReturnType<typeof vi.fn>;
    findOwnedQuote: ReturnType<typeof vi.fn>;
    list: ReturnType<typeof vi.fn>;
    summaryData: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  service: QuotesService;
  userSettingsContextService: { resolve: ReturnType<typeof vi.fn> };
} {
  const repository = {
    authorQuoteLinks: vi.fn().mockResolvedValue([]),
    bookQuoteCounts: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    create: vi.fn().mockResolvedValue(quote()),
    filterCounts: vi.fn().mockResolvedValue(filterCounts()),
    findOwnedBook: vi.fn().mockResolvedValue(ownedBook()),
    findOwnedQuote: vi.fn().mockResolvedValue(quote()),
    list: vi.fn().mockResolvedValue([]),
    summaryData: vi.fn(),
    update: vi.fn().mockResolvedValue(quote()),
  };

  const mediaService = { buildViewOrNull: vi.fn().mockReturnValue(null) };

  const lifecycleService = {
    softDelete: vi.fn().mockResolvedValue({
      deletedAt: NOW.toISOString(),
      purgeAt: NOW.toISOString(),
      quoteId: QUOTE_ID,
    }),
  };

  const createIntentService = { createOnce: vi.fn().mockResolvedValue(quote()) };

  const userSettingsContextService = {
    resolve: vi.fn().mockResolvedValue({ timezone: "Europe/Kyiv", weekStartDay: 1 }),
  };

  const service = new QuotesService(
    repository as unknown as QuotesRepository,
    mediaService as unknown as MediaService,
    lifecycleService as unknown as QuoteLifecycleService,
    createIntentService as unknown as QuoteCreateIntentService,
    userSettingsContextService as unknown as UserSettingsContextService,
  );

  return {
    createIntentService,
    lifecycleService,
    mediaService,
    repository,
    service,
    userSettingsContextService,
  };
}

function createInput(overrides: Partial<CreateQuoteInput> = {}): CreateQuoteInput {
  return {
    chapter: null,
    comment: null,
    isFavorite: false,
    isSpoiler: false,
    page: null,
    text: "Fear is the mind-killer",
    ...overrides,
  };
}

function filterCounts(overrides: Partial<QuoteFilterCounts> = {}): QuoteFilterCounts {
  return {
    all: 0,
    favorites: 0,
    no_spoiler: 0,
    with_comment: 0,
    with_spoiler: 0,
    without_comment: 0,
    ...overrides,
  };
}

function ownedBook(overrides: Partial<OwnedBook> = {}): OwnedBook {
  return { id: BOOK_ID, pagesCount: null, ...overrides };
}

function query(overrides: Partial<QuotesQuery> = {}): QuotesQuery {
  return {
    bookId: undefined,
    filter: "all",
    pageNumber: 1,
    pageSize: 12,
    q: undefined,
    searchIn: "quotes_and_book",
    sort: "newest",
    ...overrides,
  };
}

function quote(overrides: Partial<QuoteWithBook> = {}): QuoteWithBook {
  return {
    book: book(),
    bookId: BOOK_ID,
    chapter: null,
    comment: null,
    createdAt: NOW,
    deletedAt: null,
    id: QUOTE_ID,
    isFavorite: false,
    isSpoiler: false,
    page: null,
    purgeAt: null,
    text: "Fear is the mind-killer",
    updatedAt: NOW,
    userId: USER_ID,
    ...overrides,
  };
}

describe("QuotesService.createForBook", () => {
  it("throws NotFoundError when the book is not owned by the user", async () => {
    const { repository, service } = buildService();
    repository.findOwnedBook.mockResolvedValue(null);

    await expect(
      service.createForBook({ bookId: BOOK_ID, input: createInput(), userId: USER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("rejects a page greater than the book's page count", async () => {
    const { repository, service } = buildService();
    repository.findOwnedBook.mockResolvedValue(ownedBook({ pagesCount: 100 }));

    await expect(
      service.createForBook({
        bookId: BOOK_ID,
        input: createInput({ page: 200 }),
        userId: USER_ID,
      }),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("accepts a page when the book has no page count", async () => {
    const { repository, service } = buildService();
    repository.findOwnedBook.mockResolvedValue(ownedBook({ pagesCount: null }));

    await service.createForBook({
      bookId: BOOK_ID,
      input: createInput({ page: 999 }),
      userId: USER_ID,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ page: 999 }) }),
      undefined,
    );
  });

  it("creates directly when the input carries no intent", async () => {
    const { createIntentService, repository, service } = buildService();

    await service.createForBook({ bookId: BOOK_ID, input: createInput(), userId: USER_ID });

    expect(repository.create).toHaveBeenCalledOnce();
    expect(createIntentService.createOnce).not.toHaveBeenCalled();
  });

  it("hands an intent the normalized data and an insert bound to the given transaction", async () => {
    const { createIntentService, repository, service } = buildService();
    const createIntent = {
      id: "55555555-5555-4555-8555-555555555555",
      issuedAt: NOW.toISOString(),
    };

    const view = await service.createForBook({
      bookId: BOOK_ID,
      input: createInput({ comment: "  memorable  ", createIntent }),
      userId: USER_ID,
    });

    expect(view.id).toBe(QUOTE_ID);
    expect(repository.create).not.toHaveBeenCalled();
    const command = createIntentService.createOnce.mock.calls[0]?.[0];
    const data = { ...createInput(), comment: "memorable" };
    expect(command).toMatchObject({
      bookId: BOOK_ID,
      data,
      intent: createIntent,
      userId: USER_ID,
    });

    const transaction = { tx: true };
    await command.insert(transaction);

    expect(repository.findOwnedBook).toHaveBeenCalledWith(
      { bookId: BOOK_ID, userId: USER_ID },
      transaction,
    );
    expect(repository.create).toHaveBeenCalledWith(
      { bookId: BOOK_ID, data, userId: USER_ID },
      transaction,
    );
  });

  it("persists the spoiler and favorite flags as given and trims blank optional text to null", async () => {
    const { repository, service } = buildService();

    await service.createForBook({
      bookId: BOOK_ID,
      input: createInput({
        chapter: "   ",
        comment: "  a memorable line  ",
        isFavorite: true,
        isSpoiler: true,
        page: 42,
      }),
      userId: USER_ID,
    });

    expect(repository.create).toHaveBeenCalledWith(
      {
        bookId: BOOK_ID,
        data: {
          chapter: null,
          comment: "a memorable line",
          isFavorite: true,
          isSpoiler: true,
          page: 42,
          text: "Fear is the mind-killer",
        },
        userId: USER_ID,
      },
      undefined,
    );
  });

  it("maps the created quote to a view with an ISO timestamp and a null cover", async () => {
    const { mediaService, repository, service } = buildService();
    repository.create.mockResolvedValue(quote({ isFavorite: true, isSpoiler: true }));

    const view = await service.createForBook({
      bookId: BOOK_ID,
      input: createInput(),
      userId: USER_ID,
    });

    expect(view).toMatchObject({
      book: { cover: null, firstAuthorName: "Frank Herbert", id: BOOK_ID, title: "Dune" },
      bookId: BOOK_ID,
      createdAt: NOW.toISOString(),
      id: QUOTE_ID,
      isFavorite: true,
      isSpoiler: true,
    });
    expect(mediaService.buildViewOrNull).toHaveBeenCalledWith(null);
  });
});

describe("QuotesService.updateForBook", () => {
  it("scopes the quote lookup to the user and the book in the path", async () => {
    const { repository, service } = buildService();

    await service.updateForBook({
      bookId: BOOK_ID,
      input: createInput(),
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });

    expect(repository.findOwnedQuote).toHaveBeenCalledWith({
      bookId: BOOK_ID,
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });
  });

  it("throws NotFoundError when the quote does not belong to the user", async () => {
    const { repository, service } = buildService();
    repository.findOwnedQuote.mockResolvedValue(null);

    await expect(
      service.updateForBook({
        bookId: BOOK_ID,
        input: createInput(),
        quoteId: QUOTE_ID,
        userId: USER_ID,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("updates only the favorite flag and leaves every other field untouched", async () => {
    const { repository, service } = buildService();

    await service.updateForBook({
      bookId: BOOK_ID,
      input: { isFavorite: true },
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });

    expect(repository.update).toHaveBeenCalledWith({
      data: { isFavorite: true },
      quoteId: QUOTE_ID,
    });
  });

  it("updates only the spoiler flag without wiping the other fields", async () => {
    const { repository, service } = buildService();

    await service.updateForBook({
      bookId: BOOK_ID,
      input: { isSpoiler: true },
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });

    expect(repository.update).toHaveBeenCalledWith({
      data: { isSpoiler: true },
      quoteId: QUOTE_ID,
    });
  });

  it("clears only the chapter when it is explicitly set to null", async () => {
    const { repository, service } = buildService();

    await service.updateForBook({
      bookId: BOOK_ID,
      input: { chapter: null },
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });

    expect(repository.update).toHaveBeenCalledWith({
      data: { chapter: null },
      quoteId: QUOTE_ID,
    });
  });

  it("never sends an omitted field to the repository", async () => {
    const { repository, service } = buildService();

    await service.updateForBook({
      bookId: BOOK_ID,
      input: { text: "revised" },
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });

    expect(repository.update).toHaveBeenCalledWith({
      data: { text: "revised" },
      quoteId: QUOTE_ID,
    });
  });

  it("rejects a page greater than the book's page count only when the page is being set", async () => {
    const { repository, service } = buildService();
    repository.findOwnedQuote.mockResolvedValue(quote({ book: book({ pagesCount: 50 }) }));

    await expect(
      service.updateForBook({
        bookId: BOOK_ID,
        input: { page: 51 },
        quoteId: QUOTE_ID,
        userId: USER_ID,
      }),
    ).rejects.toBeInstanceOf(BadRequestError);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("does not check the page bound when the page is omitted on edit", async () => {
    const { repository, service } = buildService();
    repository.findOwnedQuote.mockResolvedValue(quote({ book: book({ pagesCount: 50 }) }));

    await service.updateForBook({
      bookId: BOOK_ID,
      input: { text: "revised" },
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });

    expect(repository.update).toHaveBeenCalledWith({
      data: { text: "revised" },
      quoteId: QUOTE_ID,
    });
  });
});

describe("QuotesService.deleteForBook", () => {
  it("throws NotFoundError when the book is not owned", async () => {
    const { lifecycleService, repository, service } = buildService();
    repository.findOwnedBook.mockResolvedValue(null);

    await expect(
      service.deleteForBook({ bookId: BOOK_ID, quoteId: QUOTE_ID, userId: USER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(lifecycleService.softDelete).not.toHaveBeenCalled();
  });

  it("throws NotFoundError when the quote is not owned", async () => {
    const { lifecycleService, repository, service } = buildService();
    repository.findOwnedQuote.mockResolvedValue(null);

    await expect(
      service.deleteForBook({ bookId: BOOK_ID, quoteId: QUOTE_ID, userId: USER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(lifecycleService.softDelete).not.toHaveBeenCalled();
  });

  it("moves the quote to the trash after verifying ownership", async () => {
    const { lifecycleService, service } = buildService();

    await service.deleteForBook({ bookId: BOOK_ID, quoteId: QUOTE_ID, userId: USER_ID });

    expect(lifecycleService.softDelete).toHaveBeenCalledWith({
      quoteId: QUOTE_ID,
      userId: USER_ID,
    });
  });
});

describe("QuotesService.facets", () => {
  it("normalizes the search term and scopes the counts by book only", async () => {
    const { repository, service } = buildService();

    await service.facets({
      query: { bookId: BOOK_ID, q: "  fear   mind  ", searchIn: "quotes_and_book" },
      userId: USER_ID,
    });

    expect(repository.filterCounts).toHaveBeenCalledWith({
      authorIds: undefined,
      bookIds: [BOOK_ID],
      createdRange: undefined,
      includeHiddenSearch: false,
      search: "fear mind",
      searchIn: "quotes_and_book",
      userId: USER_ID,
    });
  });

  it("gives every facet count the reader-local range of the chosen days", async () => {
    const { repository, service, userSettingsContextService } = buildService();

    await service.facets({
      query: { createdFrom: "2026-03-29", createdTo: "2026-03-29", searchIn: "quotes_and_book" },
      userId: USER_ID,
    });

    const createdRange = {
      before: new Date("2026-03-29T21:00:00.000Z"),
      from: new Date("2026-03-28T22:00:00.000Z"),
    };
    expect(userSettingsContextService.resolve).toHaveBeenCalledWith(USER_ID);
    expect(repository.filterCounts).toHaveBeenCalledWith(expect.objectContaining({ createdRange }));
    expect(repository.bookQuoteCounts).toHaveBeenCalledTimes(2);
    for (const [dataset] of repository.bookQuoteCounts.mock.calls) {
      expect(dataset).toMatchObject({ createdRange });
    }
  });

  it("folds a legacy bookId and an explicit book list into one set of ids", async () => {
    const { repository, service } = buildService();

    await service.facets({
      query: { book: [OTHER_BOOK_ID, BOOK_ID], bookId: BOOK_ID, searchIn: "quotes_and_book" },
      userId: USER_ID,
    });

    expect(repository.filterCounts).toHaveBeenCalledWith(
      expect.objectContaining({ bookIds: [OTHER_BOOK_ID, BOOK_ID] }),
    );
  });

  it("leaves each facet dimension out of its own counts", async () => {
    const { repository, service } = buildService();

    await service.facets({
      query: { author: [AUTHOR_ID], book: [BOOK_ID], searchIn: "quotes_and_book" },
      userId: USER_ID,
    });

    expect(repository.bookQuoteCounts).toHaveBeenCalledWith(
      expect.objectContaining({ authorIds: [AUTHOR_ID], bookIds: undefined }),
    );
    expect(repository.bookQuoteCounts).toHaveBeenCalledWith(
      expect.objectContaining({ authorIds: undefined, bookIds: [BOOK_ID] }),
    );
  });

  it("drops a blank search term instead of scoping the counts to it", async () => {
    const { repository, service } = buildService();

    await service.facets({ query: { q: "   ", searchIn: "quotes_and_book" }, userId: USER_ID });

    expect(repository.filterCounts).toHaveBeenCalledWith({
      authorIds: undefined,
      bookIds: undefined,
      createdRange: undefined,
      includeHiddenSearch: false,
      search: undefined,
      searchIn: "quotes_and_book",
      userId: USER_ID,
    });
  });

  it("maps each repository filter count onto its own facet field", async () => {
    const { repository, service } = buildService();
    repository.filterCounts.mockResolvedValue(
      filterCounts({
        all: 9,
        favorites: 4,
        no_spoiler: 7,
        with_comment: 3,
        with_spoiler: 2,
        without_comment: 6,
      }),
    );

    const view = await service.facets({
      query: { searchIn: "quotes_and_book" },
      userId: USER_ID,
    });

    expect(view).toEqual({
      authors: [],
      books: [],
      favoritesCount: 4,
      spoilerCount: 2,
      totalCount: 9,
      withCommentCount: 3,
      withoutCommentCount: 6,
      withoutSpoilerCount: 7,
    });
  });
});

describe("QuotesService.list", () => {
  it("normalizes the search term and translates paging into skip and take", async () => {
    const { repository, service } = buildService();
    repository.count.mockResolvedValue(30);

    const result = await service.list({
      query: query({ pageNumber: 3, pageSize: 10, q: "  fear   mind  " }),
      userId: USER_ID,
    });

    expect(repository.list).toHaveBeenCalledWith({
      bookId: undefined,
      filter: "all",
      includeHiddenSearch: false,
      search: "fear mind",
      searchIn: "quotes_and_book",
      skip: 20,
      sort: "newest",
      take: 10,
      userId: USER_ID,
    });
    expect(result).toMatchObject({ page: 3, pagesCount: 3, pageSize: 10, totalCount: 30 });
  });
});

describe("QuotesService search scope", () => {
  it("forwards a quotes-only search scope to the facet counts and the list queries", async () => {
    const { repository, service } = buildService();

    await service.facets({ query: { q: "fear", searchIn: "quotes" }, userId: USER_ID });
    await service.list({ query: query({ q: "fear", searchIn: "quotes" }), userId: USER_ID });

    expect(repository.filterCounts).toHaveBeenCalledWith(
      expect.objectContaining({ searchIn: "quotes" }),
    );
    expect(repository.list).toHaveBeenCalledWith(expect.objectContaining({ searchIn: "quotes" }));
    expect(repository.count).toHaveBeenCalledWith(expect.objectContaining({ searchIn: "quotes" }));
  });
});

describe("QuotesService.summary", () => {
  it("maps aggregate repository data into the summary view", async () => {
    const { repository, service } = buildService();
    repository.summaryData.mockResolvedValue({
      authorLinks: [{ author: { id: AUTHOR_ID, name: "Frank Herbert" }, bookId: BOOK_ID }],
      bookCounts: [{ bookId: BOOK_ID, count: 4, title: "Dune" }],
      favorites: 2,
      spoiler: 1,
      total: 4,
      withComment: 3,
    });

    const summary = await service.summary({ userId: USER_ID });

    expect(summary).toEqual({
      averageQuotesPerQuotedBook: 4,
      favoritesCount: 2,
      quotedBooksCount: 1,
      spoilerCount: 1,
      topAuthor: { leadersCount: 1, name: "Frank Herbert", quotesCount: 4 },
      topBook: { leadersCount: 1, quotesCount: 4, title: "Dune" },
      totalCount: 4,
      withCommentCount: 3,
      withoutSpoilerCount: 3,
    });
  });

  it("averages across quoted books and ranks the canonical author relation", async () => {
    const { repository, service } = buildService();
    repository.summaryData.mockResolvedValue({
      authorLinks: [
        { author: { id: AUTHOR_ID, name: "Frank Herbert" }, bookId: BOOK_ID },
        { author: { id: AUTHOR_ID, name: "Frank Herbert" }, bookId: OTHER_BOOK_ID },
      ],
      bookCounts: [
        { bookId: BOOK_ID, count: 4, title: "Dune" },
        { bookId: OTHER_BOOK_ID, count: 3, title: "Messiah" },
      ],
      favorites: 0,
      spoiler: 0,
      total: 7,
      withComment: 0,
    });

    const summary = await service.summary({ userId: USER_ID });

    expect(summary.quotedBooksCount).toBe(2);
    expect(summary.averageQuotesPerQuotedBook).toBe(3.5);
    expect(summary.topBook).toEqual({
      leadersCount: 1,
      quotesCount: 4,
      title: "Dune",
    });
    expect(summary.topAuthor).toEqual({
      leadersCount: 1,
      name: "Frank Herbert",
      quotesCount: 7,
    });
  });

  it("returns null tops and no average when the user has no quotes", async () => {
    const { repository, service } = buildService();
    repository.summaryData.mockResolvedValue({
      authorLinks: [],
      bookCounts: [],
      favorites: 0,
      spoiler: 0,
      total: 0,
      withComment: 0,
    });

    const summary = await service.summary({ userId: USER_ID });

    expect(summary).toEqual({
      averageQuotesPerQuotedBook: null,
      favoritesCount: 0,
      quotedBooksCount: 0,
      spoilerCount: 0,
      topAuthor: null,
      topBook: null,
      totalCount: 0,
      withCommentCount: 0,
      withoutSpoilerCount: 0,
    });
  });
});
