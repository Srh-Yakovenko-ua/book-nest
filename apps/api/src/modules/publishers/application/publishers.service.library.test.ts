import type { Nullable } from "@app/shared";

import { describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { Prisma } from "../../../generated/prisma/client.js";
import type { PublisherModel } from "../../../generated/prisma/models.js";
import type { MediaService } from "../../media/index.js";
import type { LibraryDetailStatsRow, LibraryStatsRow } from "../domain/publisher-library.mapper.js";
import type { PublisherOverviewRepository } from "../infrastructure/publisher-overview.repository.js";
import type {
  PublishersRepository,
  PublisherWithNames,
} from "../infrastructure/publishers.repository.js";

import { ConflictError, ForbiddenError, NotFoundError } from "../../../core/exceptions/errors.js";
import { PublishersService } from "./publishers.service.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "99999999-9999-4999-8999-999999999999";
const PUBLISHER_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_PUBLISHER_ID = "44444444-4444-4444-8444-444444444444";

const QUICK_COUNTS = { all: 6, read: 2, reading: 2, series: 1, to_buy: 1 };

type RepositoryMock = {
  aggregateLibrary: ReturnType<typeof vi.fn>;
  aggregateLibraryDetail: ReturnType<typeof vi.fn>;
  countBooks: ReturnType<typeof vi.fn>;
  countLibrary: ReturnType<typeof vi.fn>;
  countLibraryQuickFilters: ReturnType<typeof vi.fn>;
  countOwnedLinkedBooks: ReturnType<typeof vi.fn>;
  deleteWithNames: ReturnType<typeof vi.fn>;
  findById: ReturnType<typeof vi.fn>;
  findNameMatches: ReturnType<typeof vi.fn>;
  summaryCounts: ReturnType<typeof vi.fn>;
  summaryPriceTotals: ReturnType<typeof vi.fn>;
  updateCustom: ReturnType<typeof vi.fn>;
  updatePrimaryName: ReturnType<typeof vi.fn>;
};

type ServiceOverrides = {
  aggregateLibrary?: LibraryStatsRow[];
  aggregateLibraryDetail?: Nullable<LibraryDetailStatsRow>;
  countBooks?: number;
  countLibrary?: number;
  findById?: Nullable<PublisherModel>;
  findNameMatches?: PublisherWithNames[];
  updateCustom?: PublisherModel;
};

function buildService(overrides: ServiceOverrides = {}): {
  repository: RepositoryMock;
  service: PublishersService;
  txClient: Prisma.TransactionClient;
} {
  const txClient = {} as Prisma.TransactionClient;
  const repository: RepositoryMock = {
    aggregateLibrary: vi.fn().mockResolvedValue(overrides.aggregateLibrary ?? []),
    aggregateLibraryDetail: vi.fn().mockResolvedValue(overrides.aggregateLibraryDetail ?? null),
    countBooks: vi.fn().mockResolvedValue(overrides.countBooks ?? 0),
    countLibrary: vi.fn().mockResolvedValue(overrides.countLibrary ?? 0),
    countLibraryQuickFilters: vi.fn().mockResolvedValue(QUICK_COUNTS),
    countOwnedLinkedBooks: vi.fn().mockResolvedValue({ activeBookCount: 0, trashedBookCount: 0 }),
    deleteWithNames: vi.fn().mockResolvedValue(undefined),
    findById: vi.fn().mockResolvedValue(overrides.findById ?? null),
    findNameMatches: vi.fn().mockResolvedValue(overrides.findNameMatches ?? []),
    summaryCounts: vi.fn(),
    summaryPriceTotals: vi.fn(),
    updateCustom: vi.fn().mockResolvedValue(overrides.updateCustom ?? publisher()),
    updatePrimaryName: vi.fn().mockResolvedValue(undefined),
  };

  const transactionRunner = {
    run: vi.fn((fn: (tx: Prisma.TransactionClient) => Promise<unknown>) => fn(txClient)),
  };

  const service = new PublishersService(
    repository as unknown as PublishersRepository,
    transactionRunner as unknown as TransactionRunner,
    {} as PublisherOverviewRepository,
    {} as MediaService,
  );

  return { repository, service, txClient };
}

function publisher(overrides: Partial<PublisherModel> = {}): PublisherModel {
  return {
    countryCode: null,
    createdAt: new Date("2026-02-01T10:00:00.000Z"),
    foundedYear: null,
    id: PUBLISHER_ID,
    logoAttribution: null,
    logoLicense: null,
    logoLicenseUrl: null,
    logoUrl: null,
    name: "My Press",
    normalizedName: "my press",
    searchText: "my press",
    updatedAt: new Date("2026-02-02T11:00:00.000Z"),
    userId: USER_ID,
    websiteUrl: null,
    wikidataId: null,
    ...overrides,
  };
}

function publisherWithNames(overrides: Partial<PublisherModel> = {}): PublisherWithNames {
  const base = publisher(overrides);
  return {
    ...base,
    names: [
      {
        id: `${base.id}-name`,
        isPrimary: true,
        locale: "uk",
        name: base.name,
        normalizedName: base.normalizedName,
        publisherId: base.id,
      },
    ],
  };
}

function statsRow(overrides: Partial<LibraryDetailStatsRow> = {}): LibraryDetailStatsRow {
  return {
    averageRating: null,
    booksCount: 3,
    countryCode: null,
    foundedYear: null,
    id: PUBLISHER_ID,
    isCustom: true,
    lastBookAddedAt: null,
    lastBookReadAt: null,
    name: "My Press",
    queueCount: 0,
    ratedBooksCount: 0,
    readCount: 0,
    readingCount: 0,
    seriesCount: 0,
    wantToBuyCount: 0,
    wantToReadCount: 0,
    websiteUrl: null,
    wishlistWithoutPriceCount: 0,
    ...overrides,
  };
}

describe("PublishersService.deleteCustom", () => {
  it("throws NotFoundError when the publisher does not exist", async () => {
    const { service } = buildService({ findById: null });

    await expect(
      service.deleteCustom({ publisherId: PUBLISHER_ID, userId: USER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws ForbiddenError when the publisher is global", async () => {
    const { service } = buildService({ findById: publisher({ userId: null }) });

    await expect(
      service.deleteCustom({ publisherId: PUBLISHER_ID, userId: USER_ID }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFoundError when the publisher belongs to another user", async () => {
    const { service } = buildService({ findById: publisher({ userId: OTHER_USER_ID }) });

    await expect(
      service.deleteCustom({ publisherId: PUBLISHER_ID, userId: USER_ID }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws a PUBLISHER_HAS_BOOKS conflict when the publisher still has linked books", async () => {
    const { repository, service } = buildService({ countBooks: 2, findById: publisher() });

    await expect(
      service.deleteCustom({ publisherId: PUBLISHER_ID, userId: USER_ID }),
    ).rejects.toMatchObject({ code: "PUBLISHER_HAS_BOOKS" });
    expect(repository.deleteWithNames).not.toHaveBeenCalled();
  });

  it("deletes the publisher with its names inside the transaction when it has no books", async () => {
    const { repository, service, txClient } = buildService({
      countBooks: 0,
      findById: publisher(),
    });

    await service.deleteCustom({ publisherId: PUBLISHER_ID, userId: USER_ID });

    expect(repository.deleteWithNames).toHaveBeenCalledWith(PUBLISHER_ID, txClient);
  });
});

describe("PublishersService.updateCustom", () => {
  const renameInput = {
    input: { name: "Renamed Press" },
    publisherId: PUBLISHER_ID,
    userId: USER_ID,
  };

  it("throws NotFoundError when the publisher does not exist", async () => {
    const { service } = buildService({ findById: null });

    await expect(service.updateCustom(renameInput)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws ForbiddenError when the publisher is global", async () => {
    const { service } = buildService({ findById: publisher({ userId: null }) });

    await expect(service.updateCustom(renameInput)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFoundError when the publisher belongs to another user", async () => {
    const { service } = buildService({ findById: publisher({ userId: OTHER_USER_ID }) });

    await expect(service.updateCustom(renameInput)).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws a PUBLISHER_DUPLICATE_NAME conflict when the new name exactly matches a different publisher", async () => {
    const { service } = buildService({
      findById: publisher(),
      findNameMatches: [
        publisherWithNames({
          id: OTHER_PUBLISHER_ID,
          name: "Renamed Press",
          normalizedName: "renamed press",
        }),
      ],
    });

    await expect(service.updateCustom(renameInput)).rejects.toBeInstanceOf(ConflictError);
    await expect(service.updateCustom(renameInput)).rejects.toMatchObject({
      code: "PUBLISHER_DUPLICATE_NAME",
    });
  });

  it("throws a PUBLISHER_DUPLICATE_NAME conflict when the new name matches another publisher alias", async () => {
    const aliasOwner = publisherWithNames({
      id: OTHER_PUBLISHER_ID,
      name: "Publishing House Renamed Press",
      normalizedName: "publishing house renamed press",
    });
    const { service } = buildService({
      findById: publisher(),
      findNameMatches: [
        {
          ...aliasOwner,
          names: [
            ...aliasOwner.names,
            {
              id: `${OTHER_PUBLISHER_ID}-alias`,
              isPrimary: false,
              locale: "uk",
              name: "Renamed Press",
              normalizedName: "renamed press",
              publisherId: OTHER_PUBLISHER_ID,
            },
          ],
        },
      ],
    });

    await expect(service.updateCustom(renameInput)).rejects.toMatchObject({
      code: "PUBLISHER_DUPLICATE_NAME",
    });
  });

  it("allows a rename that resolves to the same publisher row", async () => {
    const { service } = buildService({
      aggregateLibraryDetail: statsRow({ name: "Renamed Press" }),
      findById: publisher(),
      findNameMatches: [publisherWithNames({ id: PUBLISHER_ID, normalizedName: "renamed press" })],
    });

    const detail = await service.updateCustom(renameInput);

    expect(detail.name).toBe("Renamed Press");
  });

  it("still throws a PUBLISHER_DUPLICATE_NAME conflict when the rename targets a global catalog publisher", async () => {
    const { service } = buildService({
      findById: publisher(),
      findNameMatches: [
        publisherWithNames({
          id: OTHER_PUBLISHER_ID,
          name: "Renamed Press",
          normalizedName: "renamed press",
          userId: null,
        }),
      ],
    });

    await expect(service.updateCustom(renameInput)).rejects.toMatchObject({
      code: "PUBLISHER_DUPLICATE_NAME",
    });
  });

  it("updates catalog fields when the unchanged name already collides with another publisher", async () => {
    const { repository, service } = buildService({
      aggregateLibraryDetail: statsRow({ foundedYear: 1999 }),
      findById: publisher(),
      findNameMatches: [publisherWithNames({ id: OTHER_PUBLISHER_ID })],
    });

    const detail = await service.updateCustom({
      input: { foundedYear: 1999, name: "My Press" },
      publisherId: PUBLISHER_ID,
      userId: USER_ID,
    });

    expect(detail.foundedYear).toBe(1999);
    expect(repository.findNameMatches).not.toHaveBeenCalled();
  });

  it("accepts a letter-case change of the publisher's own name", async () => {
    const { repository, service, txClient } = buildService({
      aggregateLibraryDetail: statsRow({ name: "MY PRESS" }),
      findById: publisher(),
      findNameMatches: [publisherWithNames({ id: OTHER_PUBLISHER_ID })],
    });

    const detail = await service.updateCustom({
      input: { name: "MY PRESS" },
      publisherId: PUBLISHER_ID,
      userId: USER_ID,
    });

    expect(detail.name).toBe("MY PRESS");
    expect(repository.updatePrimaryName).toHaveBeenCalledWith(
      { name: "MY PRESS", normalizedName: "my press", publisherId: PUBLISHER_ID },
      txClient,
    );
  });

  it("lets the rename through when no exact or alias match exists", async () => {
    const { repository, service } = buildService({
      aggregateLibraryDetail: statsRow({ name: "Renamed Press" }),
      findById: publisher(),
      findNameMatches: [],
    });

    const detail = await service.updateCustom(renameInput);

    expect(detail.name).toBe("Renamed Press");
    expect(repository.updateCustom).toHaveBeenCalled();
  });

  it("skips the duplicate-name check when no name is provided", async () => {
    const { repository, service } = buildService({
      aggregateLibraryDetail: statsRow(),
      findById: publisher(),
    });

    await service.updateCustom({
      input: { countryCode: "UA" },
      publisherId: PUBLISHER_ID,
      userId: USER_ID,
    });

    expect(repository.findNameMatches).not.toHaveBeenCalled();
  });

  it("updates the primary name only when a rename is requested", async () => {
    const { repository, service, txClient } = buildService({
      aggregateLibraryDetail: statsRow(),
      findById: publisher(),
    });

    await service.updateCustom(renameInput);

    expect(repository.updatePrimaryName).toHaveBeenCalledWith(
      { name: "Renamed Press", normalizedName: "renamed press", publisherId: PUBLISHER_ID },
      txClient,
    );
  });

  it("does not touch the primary name when only catalog fields change", async () => {
    const { repository, service } = buildService({
      aggregateLibraryDetail: statsRow(),
      findById: publisher(),
    });

    await service.updateCustom({
      input: { foundedYear: 1999 },
      publisherId: PUBLISHER_ID,
      userId: USER_ID,
    });

    expect(repository.updatePrimaryName).not.toHaveBeenCalled();
  });

  it("returns the recomputed library detail when the publisher has books", async () => {
    const { service } = buildService({
      aggregateLibraryDetail: statsRow({ booksCount: 4, name: "Renamed Press" }),
      findById: publisher(),
    });

    const detail = await service.updateCustom(renameInput);

    expect(detail).toMatchObject({ name: "Renamed Press", stats: { booksCount: 4 } });
  });

  it("throws NotFoundError when the publisher disappears before the detail is read", async () => {
    const { service } = buildService({
      aggregateLibraryDetail: null,
      findById: publisher(),
    });

    await expect(service.updateCustom(renameInput)).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("PublishersService.libraryList", () => {
  const baseQuery = {
    filter: "all",
    geography: "all",
    locale: "uk",
    order: "desc",
    pageNumber: 1,
    pageSize: 10,
    sort: "booksCount",
    source: "all",
  } as const;

  it("treats an absent hasBooksToBuy flag as false", async () => {
    const { repository, service } = buildService();

    await service.libraryList({ query: { ...baseQuery }, userId: USER_ID });

    expect(repository.aggregateLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ hasBooksToBuy: false, hasRatedBooks: false, hasSeries: false }),
    );
  });

  it("forwards the having flags when they are explicitly true", async () => {
    const { repository, service } = buildService();

    await service.libraryList({
      query: { ...baseQuery, hasBooksToBuy: true, hasRatedBooks: true, hasSeries: true },
      userId: USER_ID,
    });

    expect(repository.aggregateLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ hasBooksToBuy: true, hasRatedBooks: true, hasSeries: true }),
    );
  });

  it("treats absent hasWantToRead and hasQueue flags as false", async () => {
    const { repository, service } = buildService();

    await service.libraryList({ query: { ...baseQuery }, userId: USER_ID });

    expect(repository.aggregateLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ hasQueue: false, hasWantToRead: false }),
    );
  });

  it("forwards the quick filter and the new advanced flags to both the page and the count", async () => {
    const { repository, service } = buildService();

    await service.libraryList({
      query: { ...baseQuery, filter: "series", hasQueue: true, hasWantToRead: true },
      userId: USER_ID,
    });

    const expected = expect.objectContaining({
      filter: "series",
      hasQueue: true,
      hasWantToRead: true,
    });
    expect(repository.aggregateLibrary).toHaveBeenCalledWith(expected);
    expect(repository.countLibrary).toHaveBeenCalledWith(expected);
  });

  it("computes skip and take from the page coordinates", async () => {
    const { repository, service } = buildService();

    await service.libraryList({
      query: { ...baseQuery, pageNumber: 3, pageSize: 15 },
      userId: USER_ID,
    });

    expect(repository.aggregateLibrary).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 30, take: 15 }),
    );
  });

  it("wraps the mapped rows in a paginator that reports the repository total", async () => {
    const { service } = buildService({
      aggregateLibrary: [statsRow({ booksCount: 5 })],
      countLibrary: 42,
    });

    const page = await service.libraryList({ query: { ...baseQuery }, userId: USER_ID });

    expect(page).toMatchObject({ page: 1, pageSize: 10, totalCount: 42 });
    expect(page.items[0]?.stats.booksCount).toBe(5);
  });
});

describe("PublishersService.libraryQuickCounts", () => {
  const baseQuery = { geography: "all", source: "all" } as const;

  it("counts under the search, geography, source and advanced flags without any quick filter", async () => {
    const { repository, service } = buildService();

    await service.libraryQuickCounts({
      query: { ...baseQuery, geography: "ua", hasQueue: true, search: "pen", source: "custom" },
      userId: USER_ID,
    });

    expect(repository.countLibraryQuickFilters).toHaveBeenCalledWith({
      geography: "ua",
      hasBooksToBuy: false,
      hasQueue: true,
      hasRatedBooks: false,
      hasSeries: false,
      hasWantToRead: false,
      search: "pen",
      source: "custom",
      userId: USER_ID,
    });
  });

  it("returns the repository totals per quick filter key", async () => {
    const { service } = buildService();

    const counts = await service.libraryQuickCounts({ query: { ...baseQuery }, userId: USER_ID });

    expect(counts).toEqual(QUICK_COUNTS);
  });

  it("does not touch the summary or the list queries", async () => {
    const { repository, service } = buildService();

    await service.libraryQuickCounts({ query: { ...baseQuery }, userId: USER_ID });

    expect(repository.aggregateLibrary).not.toHaveBeenCalled();
    expect(repository.countLibrary).not.toHaveBeenCalled();
    expect(repository.summaryCounts).not.toHaveBeenCalled();
  });
});
