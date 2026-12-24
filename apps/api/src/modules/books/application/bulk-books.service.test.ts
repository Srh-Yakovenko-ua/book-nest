import type {
  BulkListsInput,
  BulkOwnershipStatusInput,
  BulkReadingStatusInput,
  BulkTagsInput,
  OwnershipStatus,
  ReadingStatus,
} from "@app/shared";
import type { Mock } from "vitest";

import { describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { ListsService } from "../../lists/application/lists.service.js";
import type { TagsService } from "../../tags/application/tags.service.js";
import type {
  BookWithRelations,
  CreateReadingProgressData,
} from "../infrastructure/books.repository.js";
import type {
  BulkBookChange,
  BulkBooksRepository,
  OwnershipSnapshot,
  QueueCandidate,
} from "../infrastructure/bulk-books.repository.js";

import { BadRequestError } from "../../../core/exceptions/errors.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { fakeOf } from "../../../test/fake.js";
import { UserSettingsContextService } from "../../profile/index.js";
import { ReadingGoalSyncService } from "../../reading-goals/index.js";
import { BooksRepository } from "../infrastructure/books.repository.js";
import { ReadingCycleRepository } from "../infrastructure/reading-cycle.repository.js";
import { BulkBooksService } from "./bulk-books.service.js";
import { ReadingLifecycleCoordinator } from "./reading-lifecycle.coordinator.js";

const TX = fakeOf<Prisma.TransactionClient>();

const USER_ID = "11111111-1111-4111-8111-111111111111";
const BOOK_A = "22222222-2222-4222-8222-222222222201";
const BOOK_B = "22222222-2222-4222-8222-222222222202";
const BOOK_C = "22222222-2222-4222-8222-222222222203";
const BOOK_D = "22222222-2222-4222-8222-222222222204";
const BOOK_E = "22222222-2222-4222-8222-222222222205";
const LIST_ID = "44444444-4444-4444-8444-444444444401";
const NO_CHANGE: BulkBookChange = { activeBookIds: [], changedBookIds: [] };

type BooksRepositoryMock = {
  acquireBookLock: Mock<BooksRepository["acquireBookLock"]>;
  acquireUserQueueLock: Mock<BooksRepository["acquireUserQueueLock"]>;
  applyOwnershipChange: Mock<BooksRepository["applyOwnershipChange"]>;
  applyReadingChange: Mock<BooksRepository["applyReadingChange"]>;
  findOwnedById: Mock<BooksRepository["findOwnedById"]>;
  lockActiveOwnedBooks: Mock<BooksRepository["lockActiveOwnedBooks"]>;
};

type BulkRepository = {
  addTagLinks: ReturnType<typeof vi.fn>;
  addToLists: ReturnType<typeof vi.fn>;
  appendToReadingQueue: ReturnType<typeof vi.fn>;
  findOwnedIds: ReturnType<typeof vi.fn>;
  findQueueCandidates: ReturnType<typeof vi.fn>;
  findTagNamesByBookId: ReturnType<typeof vi.fn>;
  lockOwnershipSnapshots: ReturnType<typeof vi.fn>;
  lockSourceListMembers: ReturnType<typeof vi.fn>;
  setFavorite: ReturnType<typeof vi.fn>;
};

function bookWithProgress(
  readingStatus: ReadingStatus,
  progress: Partial<CreateReadingProgressData> = {},
): BookWithRelations {
  return fakeOf<BookWithRelations>({
    pagesCount: 320,
    readingProgress: fakeOf<NonNullable<BookWithRelations["readingProgress"]>>({
      abandonedAt: null,
      currentPage: 120,
      finishedAt: null,
      impression: null,
      lastProgressUpdateAt: null,
      note: null,
      pausedAt: null,
      rating: null,
      startedAt: new Date("2026-03-01T00:00:00.000Z"),
      ...progress,
    }),
    readingStatus,
  });
}

function buildService(
  overrides: {
    addToLists?: BulkBookChange;
    appendToReadingQueue?: string[];
    listIds?: string[];
    ownedBook?: BookWithRelations;
    ownedBookIds?: string[];
    ownershipSnapshots?: OwnershipSnapshot[];
    queueCandidates?: QueueCandidate[];
    setFavorite?: BulkBookChange;
    sourceListMemberIds?: string[];
    tagNamesByBookId?: Record<string, string[]>;
  } = {},
): {
  booksRepository: BooksRepositoryMock;
  bulkBooksRepository: BulkRepository;
  listsService: { resolveListsForBook: ReturnType<typeof vi.fn> };
  readingGoalSyncService: ReadingGoalSyncService;
  readingLifecycleCoordinator: { apply: Mock };
  service: BulkBooksService;
  tagsService: { resolveOrCreateMany: ReturnType<typeof vi.fn> };
} {
  const bulkBooksRepository: BulkRepository = {
    addTagLinks: vi
      .fn()
      .mockImplementation((links: { bookId: string }[]) =>
        Promise.resolve([...new Set(links.map((link) => link.bookId))]),
      ),
    addToLists: vi.fn().mockResolvedValue(overrides.addToLists ?? NO_CHANGE),
    appendToReadingQueue: vi.fn().mockResolvedValue(overrides.appendToReadingQueue ?? []),
    findOwnedIds: vi.fn().mockResolvedValue(overrides.ownedBookIds ?? [BOOK_A]),
    findQueueCandidates: vi.fn().mockResolvedValue(overrides.queueCandidates ?? []),
    findTagNamesByBookId: vi
      .fn()
      .mockResolvedValue(
        new Map(
          Object.entries(overrides.tagNamesByBookId ?? {}).map(([bookId, names]) => [
            bookId,
            new Set(names),
          ]),
        ),
      ),
    lockOwnershipSnapshots: vi.fn().mockResolvedValue(overrides.ownershipSnapshots ?? []),
    lockSourceListMembers: vi.fn().mockResolvedValue(overrides.sourceListMemberIds ?? []),
    setFavorite: vi.fn().mockResolvedValue(overrides.setFavorite ?? NO_CHANGE),
  };
  const booksRepository: BooksRepositoryMock = {
    acquireBookLock: vi.fn<BooksRepository["acquireBookLock"]>().mockResolvedValue(undefined),
    acquireUserQueueLock: vi
      .fn<BooksRepository["acquireUserQueueLock"]>()
      .mockResolvedValue(undefined),
    applyOwnershipChange: vi
      .fn<BooksRepository["applyOwnershipChange"]>()
      .mockResolvedValue("applied"),
    applyReadingChange: vi.fn<BooksRepository["applyReadingChange"]>().mockResolvedValue(undefined),
    findOwnedById: vi
      .fn<BooksRepository["findOwnedById"]>()
      .mockResolvedValue(overrides.ownedBook ?? null),
    lockActiveOwnedBooks: vi.fn<BooksRepository["lockActiveOwnedBooks"]>(({ bookIds }) =>
      Promise.resolve([...bookIds].sort()),
    ),
  };
  const tagsService = {
    resolveOrCreateMany: vi
      .fn()
      .mockImplementation((_userId: string, names: string[]) =>
        Promise.resolve(names.map(tagIdOf)),
      ),
  };
  const listsService = {
    resolveListsForBook: vi.fn().mockResolvedValue(overrides.listIds ?? []),
  };
  const transactionRunner = {
    run: vi.fn(<T>(work: (client: Prisma.TransactionClient) => Promise<T>): Promise<T> => work(TX)),
  };

  const readingGoalSyncService = fakeOf<ReadingGoalSyncService>({
    syncBooks: vi.fn().mockResolvedValue(undefined),
  });
  const readingLifecycleCoordinator = { apply: vi.fn().mockResolvedValue(undefined) };

  const service = new BulkBooksService(
    bulkBooksRepository as unknown as BulkBooksRepository,
    tagsService as unknown as TagsService,
    listsService as unknown as ListsService,
    transactionRunner as unknown as TransactionRunner,
    readingGoalSyncService,
    fakeOf<BooksRepository>(booksRepository),
    fakeOf<ReadingLifecycleCoordinator>(readingLifecycleCoordinator),
    fakeOf<UserSettingsContextService>({ today: vi.fn().mockResolvedValue("2026-07-07") }),
    fakeOf<ReadingCycleRepository>({
      findContext: vi.fn().mockResolvedValue({
        activeCycle: null,
        hasFinishedCycle: false,
        latestTerminalCycle: null,
      }),
    }),
  );

  return {
    booksRepository,
    bulkBooksRepository,
    listsService,
    readingGoalSyncService,
    readingLifecycleCoordinator,
    service,
    tagsService,
  };
}

function callOrder(
  { mock }: { mock: { invocationCallOrder: number[] } },
  call: "first" | "last",
): number {
  const order = mock.invocationCallOrder.at(call === "first" ? 0 : -1);
  return order ?? Number.NaN;
}

function ownedBooksById(
  booksRepository: BooksRepositoryMock,
  books: Record<string, BookWithRelations>,
): void {
  booksRepository.findOwnedById.mockImplementation((_userId, bookId) =>
    Promise.resolve(books[bookId] ?? null),
  );
}

function ownedReadingBook(): BookWithRelations {
  return fakeOf<BookWithRelations>({
    pagesCount: 320,
    readingProgress: null,
    readingStatus: "reading",
  });
}

function ownershipSnapshot(
  id: string,
  ownershipStatus: OwnershipStatus,
  flags: Partial<Omit<OwnershipSnapshot, "id" | "ownershipStatus">> = {},
): OwnershipSnapshot {
  return {
    hasActiveLoan: false,
    hasActiveOrderItem: false,
    hasPurchaseInfo: false,
    id,
    ownershipStatus,
    ...flags,
  };
}

function tagIdOf(name: string): string {
  return `id of ${name}`;
}

function tagNames(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `tag ${index + 1}`);
}

describe("BulkBooksService.addTags", () => {
  it("creates nothing when no tags are requested", async () => {
    const { bulkBooksRepository, service, tagsService } = buildService({ ownedBookIds: [BOOK_A] });
    const input: BulkTagsInput = { bookIds: [BOOK_A], tags: [] };

    const result = await service.addTags({ input, userId: USER_ID });

    expect(result).toMatchObject({ affected: 0 });
    expect(tagsService.resolveOrCreateMany).not.toHaveBeenCalled();
    expect(bulkBooksRepository.addTagLinks).not.toHaveBeenCalled();
  });

  it("creates no tags when no books are owned", async () => {
    const { bulkBooksRepository, service, tagsService } = buildService({ ownedBookIds: [] });
    const input: BulkTagsInput = { bookIds: [BOOK_A], tags: ["dark academia"] };

    const result = await service.addTags({ input, userId: USER_ID });

    expect(result).toEqual({
      affected: 0,
      items: [{ bookId: BOOK_A, outcome: "skipped", reasonCode: "unavailable" }],
    });
    expect(tagsService.resolveOrCreateMany).not.toHaveBeenCalled();
    expect(bulkBooksRepository.addTagLinks).not.toHaveBeenCalled();
  });

  it("links only the missing tags and reports each book on its own", async () => {
    const { bulkBooksRepository, service, tagsService } = buildService({
      ownedBookIds: [BOOK_A, BOOK_B, BOOK_D],
      tagNamesByBookId: { [BOOK_A]: ["epic"], [BOOK_B]: ["dark academia", "epic"], [BOOK_D]: [] },
    });
    const input: BulkTagsInput = {
      bookIds: [BOOK_A, BOOK_B, BOOK_C, BOOK_D],
      tags: ["Dark Academia", "epic"],
    };

    const result = await service.addTags({ input, userId: USER_ID });

    expect(tagsService.resolveOrCreateMany).toHaveBeenCalledWith(
      USER_ID,
      ["Dark Academia", "epic"],
      TX,
    );
    expect(bulkBooksRepository.addTagLinks).toHaveBeenCalledWith(
      [
        { bookId: BOOK_A, tagId: tagIdOf("Dark Academia") },
        { bookId: BOOK_D, tagId: tagIdOf("Dark Academia") },
        { bookId: BOOK_D, tagId: tagIdOf("epic") },
      ],
      TX,
    );
    expect(result).toEqual({
      affected: 2,
      items: [
        { bookId: BOOK_A, outcome: "succeeded" },
        { bookId: BOOK_B, outcome: "skipped", reasonCode: "already_set" },
        { bookId: BOOK_C, outcome: "skipped", reasonCode: "unavailable" },
        { bookId: BOOK_D, outcome: "succeeded" },
      ],
    });
  });

  it("leaves a 14-tag book unchanged while a 12-tag book takes both new tags", async () => {
    const { bulkBooksRepository, service } = buildService({
      ownedBookIds: [BOOK_A, BOOK_B],
      tagNamesByBookId: { [BOOK_A]: tagNames(14), [BOOK_B]: tagNames(12) },
    });
    const input: BulkTagsInput = { bookIds: [BOOK_A, BOOK_B], tags: ["new one", "new two"] };

    const result = await service.addTags({ input, userId: USER_ID });

    expect(bulkBooksRepository.addTagLinks).toHaveBeenCalledWith(
      [
        { bookId: BOOK_B, tagId: tagIdOf("new one") },
        { bookId: BOOK_B, tagId: tagIdOf("new two") },
      ],
      TX,
    );
    expect(result).toEqual({
      affected: 1,
      items: [
        {
          bookId: BOOK_A,
          detailCode: "tag_limit",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
        { bookId: BOOK_B, outcome: "succeeded" },
      ],
    });
  });

  it("creates only the tags an eligible book needs", async () => {
    const { service, tagsService } = buildService({
      ownedBookIds: [BOOK_A, BOOK_B],
      tagNamesByBookId: { [BOOK_A]: tagNames(15), [BOOK_B]: ["epic"] },
    });
    const input: BulkTagsInput = { bookIds: [BOOK_A, BOOK_B], tags: ["epic", "slow burn"] };

    await service.addTags({ input, userId: USER_ID });

    expect(tagsService.resolveOrCreateMany).toHaveBeenCalledWith(USER_ID, ["slow burn"], TX);
  });

  it("creates no tags when every book is over the limit or already tagged", async () => {
    const { bulkBooksRepository, service, tagsService } = buildService({
      ownedBookIds: [BOOK_A, BOOK_B],
      tagNamesByBookId: { [BOOK_A]: tagNames(20), [BOOK_B]: ["slow burn"] },
    });
    const input: BulkTagsInput = { bookIds: [BOOK_A, BOOK_B], tags: ["slow burn"] };

    const result = await service.addTags({ input, userId: USER_ID });

    expect(result.items).toEqual([
      {
        bookId: BOOK_A,
        detailCode: "tag_limit",
        outcome: "skipped",
        reasonCode: "not_eligible",
      },
      { bookId: BOOK_B, outcome: "skipped", reasonCode: "already_set" },
    ]);
    expect(tagsService.resolveOrCreateMany).not.toHaveBeenCalled();
    expect(bulkBooksRepository.addTagLinks).not.toHaveBeenCalled();
  });

  it("locks the owned books in id order before reading their tags", async () => {
    const { booksRepository, bulkBooksRepository, service } = buildService({
      ownedBookIds: [BOOK_B, BOOK_A],
    });
    const input: BulkTagsInput = { bookIds: [BOOK_B, BOOK_A], tags: ["epic"] };

    await service.addTags({ input, userId: USER_ID });

    expect(booksRepository.acquireBookLock.mock.calls).toEqual([
      [BOOK_A, TX],
      [BOOK_B, TX],
    ]);
    expect(callOrder(booksRepository.acquireBookLock, "last")).toBeLessThan(
      callOrder(booksRepository.lockActiveOwnedBooks, "first"),
    );
    expect(callOrder(booksRepository.lockActiveOwnedBooks, "last")).toBeLessThan(
      callOrder(bulkBooksRepository.findTagNamesByBookId, "first"),
    );
  });
});

describe("BulkBooksService.addToLists", () => {
  it("returns zero affected and skips the repository when no lists resolve", async () => {
    const { bulkBooksRepository, service } = buildService({ listIds: [], ownedBookIds: [BOOK_A] });
    const input: BulkListsInput = { bookIds: [BOOK_A] };

    const result = await service.addToLists({ input, userId: USER_ID });

    expect(result).toMatchObject({ affected: 0 });
    expect(bulkBooksRepository.addToLists).not.toHaveBeenCalled();
  });

  it("creates no lists and skips the repository when no books are owned", async () => {
    const { bulkBooksRepository, listsService, service } = buildService({
      listIds: [LIST_ID],
      ownedBookIds: [],
    });
    const input: BulkListsInput = { bookIds: [BOOK_A], newLists: [{ name: "Summer" }] };

    const result = await service.addToLists({ input, userId: USER_ID });

    expect(result).toMatchObject({ affected: 0 });
    expect(listsService.resolveListsForBook).not.toHaveBeenCalled();
    expect(bulkBooksRepository.addToLists).not.toHaveBeenCalled();
  });

  it("passes the owned book ids and resolved list ids to the repository", async () => {
    const { bulkBooksRepository, listsService, service } = buildService({
      addToLists: { activeBookIds: [BOOK_A], changedBookIds: [BOOK_A] },
      listIds: [LIST_ID],
      ownedBookIds: [BOOK_A],
    });
    const input: BulkListsInput = { bookIds: [BOOK_A], listIds: [LIST_ID] };

    const result = await service.addToLists({ input, userId: USER_ID });

    expect(listsService.resolveListsForBook).toHaveBeenCalledWith(
      { input: { listIds: [LIST_ID], newLists: undefined }, userId: USER_ID },
      TX,
    );
    expect(bulkBooksRepository.addToLists).toHaveBeenCalledWith(
      { bookIds: [BOOK_A], listIds: [LIST_ID], now: expect.any(Date), userId: USER_ID },
      TX,
    );
    expect(result).toMatchObject({ affected: 1 });
  });
});

describe("BulkBooksService.addToReadingQueue", () => {
  it("queues with the default normal priority and returns the affected count", async () => {
    const { bulkBooksRepository, service } = buildService({
      appendToReadingQueue: [BOOK_A, BOOK_B],
      queueCandidates: [
        { id: BOOK_A, queuePosition: null, readingStatus: "want_to_read" },
        { id: BOOK_B, queuePosition: null, readingStatus: "not_started" },
      ],
    });

    const result = await service.addToReadingQueue({
      input: { bookIds: [BOOK_A, BOOK_B] },
      userId: USER_ID,
    });

    expect(bulkBooksRepository.appendToReadingQueue).toHaveBeenCalledWith(
      { bookIds: [BOOK_A, BOOK_B], queuePriority: "normal", userId: USER_ID },
      TX,
    );
    expect(result).toMatchObject({ affected: 2 });
  });

  it("appends only eligible books, once each, in the requested order", async () => {
    const { bulkBooksRepository, service } = buildService({
      appendToReadingQueue: [BOOK_B, BOOK_A],
      queueCandidates: [
        { id: BOOK_A, queuePosition: null, readingStatus: "want_to_read" },
        { id: BOOK_B, queuePosition: null, readingStatus: "paused" },
        { id: BOOK_C, queuePosition: null, readingStatus: "finished" },
        { id: BOOK_D, queuePosition: 2, readingStatus: "not_started" },
        { id: BOOK_E, queuePosition: null, readingStatus: "reading" },
      ],
    });

    const result = await service.addToReadingQueue({
      input: { bookIds: [BOOK_B, BOOK_C, BOOK_A, BOOK_D, BOOK_E, BOOK_B] },
      userId: USER_ID,
    });

    expect(result).toEqual({
      affected: 2,
      items: [
        { bookId: BOOK_B, outcome: "succeeded" },
        {
          bookId: BOOK_C,
          detailCode: "not_queueable",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
        { bookId: BOOK_A, outcome: "succeeded" },
        { bookId: BOOK_D, outcome: "skipped", reasonCode: "already_set" },
        {
          bookId: BOOK_E,
          detailCode: "not_queueable",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
      ],
    });

    expect(bulkBooksRepository.findQueueCandidates).toHaveBeenCalledWith(
      { bookIds: [BOOK_B, BOOK_C, BOOK_A, BOOK_D, BOOK_E], userId: USER_ID },
      TX,
    );
    expect(bulkBooksRepository.appendToReadingQueue).toHaveBeenCalledWith(
      { bookIds: [BOOK_B, BOOK_A], queuePriority: "normal", userId: USER_ID },
      TX,
    );
  });

  it("takes the user queue lock before reading the candidates", async () => {
    const { booksRepository, bulkBooksRepository, service } = buildService();

    await service.addToReadingQueue({ input: { bookIds: [BOOK_A] }, userId: USER_ID });

    expect(booksRepository.acquireUserQueueLock).toHaveBeenCalledWith(USER_ID, TX);
    expect(callOrder(booksRepository.acquireUserQueueLock, "first")).toBeLessThan(
      callOrder(bulkBooksRepository.findQueueCandidates, "first"),
    );
  });

  it("reports the number the repository actually appended, not the eligible count", async () => {
    const { service } = buildService({
      appendToReadingQueue: [BOOK_A],
      queueCandidates: [
        { id: BOOK_A, queuePosition: null, readingStatus: "want_to_read" },
        { id: BOOK_B, queuePosition: null, readingStatus: "want_to_read" },
      ],
    });

    const result = await service.addToReadingQueue({
      input: { bookIds: [BOOK_A, BOOK_B] },
      userId: USER_ID,
    });

    expect(result).toMatchObject({ affected: 1 });
  });
});

describe("BulkBooksService.setFavorite", () => {
  it("forwards the favorite flag and returns the affected count", async () => {
    const { bulkBooksRepository, service } = buildService({
      setFavorite: { activeBookIds: [BOOK_A, BOOK_B], changedBookIds: [BOOK_B] },
    });

    const result = await service.setFavorite({
      input: { bookIds: [BOOK_A, BOOK_B, BOOK_C], isFavorite: true },
      userId: USER_ID,
    });

    expect(bulkBooksRepository.setFavorite).toHaveBeenCalledWith(
      {
        bookIds: [BOOK_A, BOOK_B, BOOK_C],
        isFavorite: true,
        now: expect.any(Date),
        userId: USER_ID,
      },
      TX,
    );
    expect(result).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK_A, outcome: "skipped", reasonCode: "already_set" },
        { bookId: BOOK_B, outcome: "succeeded" },
        { bookId: BOOK_C, outcome: "skipped", reasonCode: "unavailable" },
      ],
    });
  });
});

describe("BulkBooksService.setReadingStatus", () => {
  it("clears the reading markers through the patch and keeps the progress row and page when the new status does not use reading progress", async () => {
    const { booksRepository, service } = buildService({
      ownedBook: bookWithProgress("reading"),
    });
    const input: BulkReadingStatusInput = { bookIds: [BOOK_A], readingStatus: "not_started" };

    await service.setReadingStatus({ input, userId: USER_ID });

    expect(booksRepository.applyReadingChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_A,
      {
        book: { readingStatus: "not_started" },
        progress: {
          abandonedAt: null,
          finishedAt: null,
          impression: null,
          note: null,
          pausedAt: null,
          rating: null,
          startedAt: null,
        },
      },
      TX,
    );
  });

  it("keeps the saved page when the new status uses reading progress", async () => {
    const { booksRepository, service } = buildService({
      ownedBook: bookWithProgress("reading"),
    });
    const input: BulkReadingStatusInput = { bookIds: [BOOK_A], readingStatus: "paused" };

    await service.setReadingStatus({ input, userId: USER_ID });

    expect(booksRepository.applyReadingChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_A,
      expect.objectContaining({
        progress: expect.not.objectContaining({ currentPage: expect.anything() }),
      }),
      TX,
    );
  });

  it("skips a book already at the requested status without writing or counting it", async () => {
    const { booksRepository, readingGoalSyncService, readingLifecycleCoordinator, service } =
      buildService({ ownedBook: ownedReadingBook() });
    const input: BulkReadingStatusInput = { bookIds: [BOOK_A], readingStatus: "reading" };

    const result = await service.setReadingStatus({ input, userId: USER_ID });

    expect(result).toMatchObject({ affected: 0 });
    expect(booksRepository.applyReadingChange).not.toHaveBeenCalled();
    expect(readingLifecycleCoordinator.apply).not.toHaveBeenCalled();
    expect(readingGoalSyncService.syncBooks).not.toHaveBeenCalled();
  });

  it("writes the requested status for every owned book", async () => {
    const { booksRepository, service } = buildService({ ownedBook: ownedReadingBook() });
    const input: BulkReadingStatusInput = { bookIds: [BOOK_A], readingStatus: "not_started" };

    await service.setReadingStatus({ input, userId: USER_ID });

    expect(booksRepository.applyReadingChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_A,
      expect.objectContaining({ book: { readingStatus: "not_started" } }),
      TX,
    );
  });

  it("skips a book that disappeared between the ownership check and the write", async () => {
    const { booksRepository, service } = buildService();
    const input: BulkReadingStatusInput = { bookIds: [BOOK_A], readingStatus: "not_started" };

    const result = await service.setReadingStatus({ input, userId: USER_ID });

    expect(result).toMatchObject({ affected: 0 });
    expect(booksRepository.applyReadingChange).not.toHaveBeenCalled();
  });

  it.each(["finished", "dnf"] as const)(
    "takes the user queue lock, then every book lock, before writing any %s change",
    async (readingStatus) => {
      const { booksRepository, service } = buildService({ ownedBookIds: [BOOK_B, BOOK_A] });
      ownedBooksById(booksRepository, {
        [BOOK_A]: bookWithProgress("reading"),
        [BOOK_B]: bookWithProgress("reading"),
      });

      await service.setReadingStatus({
        input: { bookIds: [BOOK_B, BOOK_A], readingStatus },
        userId: USER_ID,
      });

      expect(booksRepository.acquireUserQueueLock).toHaveBeenCalledWith(USER_ID, TX);
      expect(booksRepository.acquireBookLock.mock.calls).toEqual([
        [BOOK_A, TX],
        [BOOK_B, TX],
      ]);
      expect(callOrder(booksRepository.acquireUserQueueLock, "first")).toBeLessThan(
        callOrder(booksRepository.acquireBookLock, "first"),
      );
      expect(callOrder(booksRepository.acquireBookLock, "last")).toBeLessThan(
        callOrder(booksRepository.applyReadingChange, "first"),
      );
      expect(booksRepository.applyReadingChange).toHaveBeenCalledTimes(2);
    },
  );

  it("leaves the user queue unlocked when the target keeps books open", async () => {
    const { booksRepository, service } = buildService({
      ownedBook: bookWithProgress("reading"),
    });

    await service.setReadingStatus({
      input: { bookIds: [BOOK_A], readingStatus: "paused" },
      userId: USER_ID,
    });

    expect(booksRepository.acquireUserQueueLock).not.toHaveBeenCalled();
    expect(booksRepository.acquireBookLock).toHaveBeenCalledWith(BOOK_A, TX);
  });

  it("syncs reading goals and counts only the books that actually changed", async () => {
    const { booksRepository, readingGoalSyncService, readingLifecycleCoordinator, service } =
      buildService({ ownedBookIds: [BOOK_A, BOOK_B, BOOK_C, BOOK_D] });
    ownedBooksById(booksRepository, {
      [BOOK_A]: bookWithProgress("reading"),
      [BOOK_B]: bookWithProgress("finished"),
      [BOOK_C]: bookWithProgress("paused", { rating: 7 }),
      [BOOK_D]: bookWithProgress("want_to_read"),
    });

    const result = await service.setReadingStatus({
      input: { bookIds: [BOOK_A, BOOK_B, BOOK_C, BOOK_D], readingStatus: "finished" },
      userId: USER_ID,
    });

    expect(result).toMatchObject({ affected: 3 });
    expect(readingGoalSyncService.syncBooks).toHaveBeenCalledWith({
      bookIds: [BOOK_A, BOOK_C, BOOK_D],
      client: TX,
      userId: USER_ID,
    });
    expect(readingLifecycleCoordinator.apply).toHaveBeenCalledTimes(3);
  });

  it.each([
    { current: "paused", progress: {}, reason: "an ambiguous resume", target: "reading" },
    { current: "finished", progress: {}, reason: "an ambiguous reread", target: "rereading" },
    {
      current: "reading",
      progress: { rating: 8 },
      reason: "a protected rating",
      target: "want_to_read",
    },
  ] satisfies {
    current: ReadingStatus;
    progress: Partial<CreateReadingProgressData>;
    reason: string;
    target: ReadingStatus;
  }[])(
    "skips $current to $target as $reason and leaves goals untouched",
    async ({ current, progress, target }) => {
      const { booksRepository, readingGoalSyncService, service } = buildService({
        ownedBook: bookWithProgress(current, progress),
      });

      const result = await service.setReadingStatus({
        input: { bookIds: [BOOK_A], readingStatus: target },
        userId: USER_ID,
      });

      expect(result).toMatchObject({ affected: 0 });
      expect(booksRepository.applyReadingChange).not.toHaveBeenCalled();
      expect(readingGoalSyncService.syncBooks).not.toHaveBeenCalled();
    },
  );
});

describe("BulkBooksService.setOwnershipStatus", () => {
  it.each([
    { current: "owned", purchaseInfo: "delete", target: "none" },
    { current: "want_to_buy", purchaseInfo: "delete", target: "none" },
    { current: "none", purchaseInfo: "delete", target: "owned" },
    { current: "want_to_buy", purchaseInfo: "delete", target: "owned" },
    { current: "none", purchaseInfo: undefined, target: "want_to_buy" },
  ] as const)(
    "moves a $current book to $target guarded by its locked status",
    async ({ current, purchaseInfo, target }) => {
      const { booksRepository, service } = buildService({
        ownershipSnapshots: [ownershipSnapshot(BOOK_A, current)],
      });

      const result = await service.setOwnershipStatus({
        input: { bookIds: [BOOK_A], ownershipStatus: target },
        userId: USER_ID,
      });

      expect(booksRepository.applyOwnershipChange).toHaveBeenCalledWith(
        USER_ID,
        BOOK_A,
        { book: expect.objectContaining({ ownershipStatus: target }), purchaseInfo },
        { expectedStatuses: [current] },
        TX,
      );
      expect(result).toMatchObject({ affected: 1 });
    },
  );

  it("locks each requested book once, in id order, inside the transaction", async () => {
    const { bulkBooksRepository, service } = buildService();

    await service.setOwnershipStatus({
      input: { bookIds: [BOOK_B, BOOK_A, BOOK_B], ownershipStatus: "owned" },
      userId: USER_ID,
    });

    expect(bulkBooksRepository.lockOwnershipSnapshots).toHaveBeenCalledWith(
      { bookIds: [BOOK_A, BOOK_B], userId: USER_ID },
      TX,
    );
  });

  it("skips books the bulk rules refuse and counts only the applied ones", async () => {
    const { booksRepository, service } = buildService({
      ownershipSnapshots: [
        ownershipSnapshot(BOOK_A, "want_to_buy"),
        ownershipSnapshot(BOOK_B, "owned"),
        ownershipSnapshot(BOOK_C, "want_to_buy", { hasActiveLoan: true }),
        ownershipSnapshot(BOOK_D, "none", { hasActiveOrderItem: true }),
        ownershipSnapshot(BOOK_E, "none", { hasPurchaseInfo: true }),
      ],
    });

    const result = await service.setOwnershipStatus({
      input: { bookIds: [BOOK_A, BOOK_B, BOOK_C, BOOK_D, BOOK_E], ownershipStatus: "owned" },
      userId: USER_ID,
    });

    expect(booksRepository.applyOwnershipChange).toHaveBeenCalledTimes(1);
    expect(booksRepository.applyOwnershipChange).toHaveBeenCalledWith(
      USER_ID,
      BOOK_A,
      expect.anything(),
      { expectedStatuses: ["want_to_buy"] },
      TX,
    );
    expect(result).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK_A, outcome: "succeeded" },
        { bookId: BOOK_B, outcome: "skipped", reasonCode: "already_set" },
        {
          bookId: BOOK_C,
          detailCode: "active_loan",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
        {
          bookId: BOOK_D,
          detailCode: "active_order",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
        {
          bookId: BOOK_E,
          detailCode: "purchase_info_at_risk",
          outcome: "skipped",
          reasonCode: "not_eligible",
        },
      ],
    });
  });

  it("does not count a book whose status changed under the guard", async () => {
    const { booksRepository, service } = buildService({
      ownershipSnapshots: [ownershipSnapshot(BOOK_A, "none"), ownershipSnapshot(BOOK_B, "none")],
    });
    booksRepository.applyOwnershipChange
      .mockResolvedValueOnce("applied")
      .mockResolvedValueOnce("status-conflict");

    const result = await service.setOwnershipStatus({
      input: { bookIds: [BOOK_A, BOOK_B], ownershipStatus: "want_to_buy" },
      userId: USER_ID,
    });

    expect(booksRepository.applyOwnershipChange).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ affected: 1 });
  });

  it("rejects a bulk loan status because each loan needs a per-book borrower", async () => {
    const { bulkBooksRepository, service } = buildService();
    const input: BulkOwnershipStatusInput = {
      bookIds: [BOOK_A],
      ownershipStatus: "borrowed_from_someone",
    };

    await expect(service.setOwnershipStatus({ input, userId: USER_ID })).rejects.toThrow(
      BadRequestError,
    );

    expect(bulkBooksRepository.lockOwnershipSnapshots).not.toHaveBeenCalled();
  });

  it.each(["in_transit", "lent_to_someone"] as const)(
    "rejects %s with a bad request before locking any book",
    async (ownershipStatus) => {
      const { booksRepository, bulkBooksRepository, service } = buildService();

      await expect(
        service.setOwnershipStatus({
          input: { bookIds: [BOOK_A], ownershipStatus },
          userId: USER_ID,
        }),
      ).rejects.toThrow(BadRequestError);

      expect(bulkBooksRepository.lockOwnershipSnapshots).not.toHaveBeenCalled();
      expect(booksRepository.applyOwnershipChange).not.toHaveBeenCalled();
    },
  );
});

describe("BulkBooksService with a source list", () => {
  it("takes the user queue lock before the source list and queues only its members", async () => {
    const { booksRepository, bulkBooksRepository, service } = buildService({
      appendToReadingQueue: [BOOK_A],
      queueCandidates: [{ id: BOOK_A, queuePosition: null, readingStatus: "want_to_read" }],
      sourceListMemberIds: [BOOK_A],
    });

    const result = await service.addToReadingQueue({
      input: { bookIds: [BOOK_A, BOOK_B], sourceListId: LIST_ID },
      userId: USER_ID,
    });

    expect(callOrder(booksRepository.acquireUserQueueLock, "first")).toBeLessThan(
      callOrder(bulkBooksRepository.lockSourceListMembers, "first"),
    );
    expect(bulkBooksRepository.findQueueCandidates).toHaveBeenCalledWith(
      { bookIds: [BOOK_A], userId: USER_ID },
      TX,
    );
    expect(result).toEqual({
      affected: 1,
      items: [
        { bookId: BOOK_A, outcome: "succeeded" },
        { bookId: BOOK_B, outcome: "skipped", reasonCode: "unavailable" },
      ],
    });
  });

  it("reports every book unavailable when the source list empties before the list locks", async () => {
    const { service } = buildService({
      addToLists: NO_CHANGE,
      listIds: [LIST_ID],
      ownedBookIds: [BOOK_A],
    });

    const result = await service.addToLists({
      input: { bookIds: [BOOK_A], newLists: [{ name: "Summer" }], sourceListId: LIST_ID },
      userId: USER_ID,
    });

    expect(result).toEqual({
      affected: 0,
      items: [{ bookId: BOOK_A, outcome: "skipped", reasonCode: "unavailable" }],
    });
  });
});
