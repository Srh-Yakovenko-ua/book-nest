import type { INestApplication } from "@nestjs/common";

import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthenticatedUser, AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { ListsModule } from "../../lists/lists.module.js";
import { ReadingQueueModule } from "../../reading-queue/reading-queue.module.js";
import { SeriesOrderCheckRepository } from "../../series-order-check/infrastructure/series-order-check.repository.js";
import { SeriesOrderCheckModule } from "../../series-order-check/series-order-check.module.js";
import { SERIES_PURGE_QUEUE_NAME } from "../../series/domain/series-purge.js";
import { SeriesModule } from "../../series/series.module.js";
import { BooksModule } from "../books.module.js";

const SERIES_NAME = "Throne of Glass";
const PARTS = [1, 2, 3];

const IN_SERIES = {
  facetAuthors: 1,
  favoritesSeries: 3,
  favoritesSolo: 1,
  filteredSeriesPart: 3,
  filteredSolo: 1,
  listFilterSeries: 3,
  listSeriesCount: 1,
  listSoloCount: 1,
  orderCheckBooks: 3,
  overviewSeries: 3,
  overviewSeriesCount: 1,
  overviewSolo: 1,
  queueSeries: 1,
  queueSeriesBooks: 3,
  queueStandaloneBooks: 1,
  searchBySeriesName: 3,
  seriesPageBooks: 3,
};

const OUT_OF_SERIES: typeof IN_SERIES = {
  facetAuthors: 0,
  favoritesSeries: 0,
  favoritesSolo: 4,
  filteredSeriesPart: 0,
  filteredSolo: 4,
  listFilterSeries: 0,
  listSeriesCount: 0,
  listSoloCount: 4,
  orderCheckBooks: 0,
  overviewSeries: 0,
  overviewSeriesCount: 0,
  overviewSolo: 4,
  queueSeries: 0,
  queueSeriesBooks: 0,
  queueStandaloneBooks: 4,
  searchBySeriesName: 0,
  seriesPageBooks: 0,
};

const queueStub = {
  add: (): Promise<void> => Promise.resolve(),
  remove: (): Promise<void> => Promise.resolve(),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let reader: AuthenticatedUser;

beforeAll(async () => {
  context = await createAuthTestContext(
    [
      AuthModule,
      BooksModule,
      ListsModule,
      ReadingQueueModule,
      SeriesModule,
      SeriesOrderCheckModule,
    ],
    [{ provide: getQueueToken(SERIES_PURGE_QUEUE_NAME), useValue: queueStub }],
  );
  app = context.app;
  prisma = app.get(PrismaService);
});

beforeEach(async () => {
  context.reset();
  reader = await context.registerVerifyAndLogin();
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

async function projectSeries(listId: string): Promise<typeof IN_SERIES> {
  const readBody = async (path: string): Promise<request.Response["body"]> => {
    const response = await send({ method: "get", path });
    expect(response.status).toBe(HttpStatus.OK);
    return response.body;
  };
  const [
    seriesParts,
    solo,
    found,
    overview,
    favorites,
    facets,
    list,
    listOverview,
    queue,
    seriesPage,
    orderCheck,
  ] = await Promise.all([
    readBody("/api/books?bookType=series_part"),
    readBody("/api/books?bookType=solo"),
    readBody(`/api/books?q=${encodeURIComponent(SERIES_NAME)}`),
    readBody("/api/books/overview"),
    readBody("/api/books/favorites-summary"),
    readBody("/api/books/facets?scope=series"),
    readBody(`/api/lists/${listId}?bookType=series_part`),
    readBody(`/api/lists/${listId}/overview`),
    readBody("/api/reading-queue/summary"),
    readBody("/api/series/overview"),
    app.get(SeriesOrderCheckRepository).loadRelevantSeries(reader.userId),
  ]);
  return {
    facetAuthors: facets.authors.length,
    favoritesSeries: favorites.series,
    favoritesSolo: favorites.solo,
    filteredSeriesPart: seriesParts.totalCount,
    filteredSolo: solo.totalCount,
    listFilterSeries: list.books.totalCount,
    listSeriesCount: listOverview.seriesCount,
    listSoloCount: listOverview.soloCount,
    orderCheckBooks: orderCheck.length,
    overviewSeries: overview.summary.series,
    overviewSeriesCount: overview.summary.seriesCount,
    overviewSolo: overview.summary.solo,
    queueSeries: queue.seriesInQueueCount,
    queueSeriesBooks: queue.seriesBooksCount,
    queueStandaloneBooks: queue.standaloneBooksCount,
    searchBySeriesName: found.totalCount,
    seriesPageBooks: seriesPage.booksInSeries,
  };
}

async function seedLibrary(): Promise<{ bookIds: string[]; listId: string; seriesId: string }> {
  const { userId } = reader;
  const author = await prisma.author.create({
    data: { name: "Sarah J. Maas", normalizedName: "sarah j. maas", userId },
  });
  const series = await prisma.series.create({
    data: {
      name: SERIES_NAME,
      normalizedName: SERIES_NAME.toLowerCase(),
      status: "ongoing",
      userId,
    },
  });
  const list = await prisma.bookList.create({
    data: { description: null, name: "Winter", normalizedName: "winter", userId },
  });
  const books = [
    ...PARTS.map((partNumber) => ({
      partNumber,
      seriesId: series.id,
      title: `Part ${String(partNumber)}`,
    })),
    { partNumber: null, seriesId: null, title: "Dune" },
  ];
  const bookIds: string[] = [];
  for (const [position, book] of books.entries()) {
    const created = await prisma.book.create({
      data: {
        ...book,
        authors: { create: { authorId: author.id, position: 0 } },
        firstAuthorName: author.name,
        genres: [],
        isFavorite: true,
        lists: { create: { listId: list.id, position } },
        ownershipStatus: "owned",
        queuePosition: position + 1,
        readingStatus: "not_started",
        userId,
      },
    });
    bookIds.push(created.id);
  }
  return { bookIds, listId: list.id, seriesId: series.id };
}

async function send({
  method,
  path,
}: {
  method: "delete" | "get" | "post";
  path: string;
}): Promise<request.Response> {
  const server = request(app.getHttpServer());
  const response = await server[method](path).set("Authorization", `Bearer ${reader.accessToken}`);
  return response;
}

function storedLinks(bookIds: string[]) {
  return prisma.book.findMany({
    orderBy: { queuePosition: "asc" },
    select: { partNumber: true, seriesId: true },
    where: { id: { in: bookIds } },
  });
}

describe("books whose series is in the trash", () => {
  it("counts them nowhere as series books and brings them back with the series", async () => {
    const { bookIds, listId, seriesId } = await seedLibrary();
    const linksBefore = await storedLinks(bookIds);
    expect(await projectSeries(listId)).toEqual(IN_SERIES);

    const trashed = await send({ method: "delete", path: `/api/series/${seriesId}` });
    expect(trashed.status).toBe(HttpStatus.OK);

    expect(await projectSeries(listId)).toEqual(OUT_OF_SERIES);
    expect(await storedLinks(bookIds)).toEqual(linksBefore);

    const restored = await send({ method: "post", path: `/api/series/${seriesId}/restore` });
    expect(restored.status).toBeLessThan(HttpStatus.BAD_REQUEST);

    expect(await projectSeries(listId)).toEqual(IN_SERIES);
    expect(await storedLinks(bookIds)).toEqual(linksBefore);
  });
});
