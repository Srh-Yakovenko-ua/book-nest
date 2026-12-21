import type {
  CharacterAggregateFactView,
  Nullable,
  PaginatedCharacterAggregateFacts,
  ReadingStatus,
} from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import {
  PaginatedCharacterAggregateFactsSchema,
  PaginatedCharacterFactsSchema,
  ReadingStatusSchema,
} from "@app/shared";
import { HttpStatus } from "@nestjs/common";
import { addMinutes } from "date-fns";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../characters.module.js";

type AppearanceIds = { bookId: string; characterId: string };

type BookSeed = { state?: BookState; title?: string };

type BookSeedCase = {
  label: string;
  seedBook: (token: string, characterId: string) => Promise<string>;
};

type BookState = Record<string, unknown>;

type CharacterSeedCase = {
  label: string;
  seedCharacter: (token: string) => Promise<string>;
};

type SeedFact = {
  chapter?: string;
  createdAt?: Date;
  id?: string;
  page?: number;
  text?: string;
  title: string;
};

const FIXTURE = {
  characterNotFoundCode: "character_not_found",
  factIds: {
    earlierTie: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    laterTie: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  },
  missingId: "99999999-9999-4999-8999-999999999999",
  seededAt: new Date("2026-01-01T09:00:00.000Z"),
  uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
} as const;

const BOOK_STATES = {
  dnf: { readingProgress: { currentPage: 100 }, readingStatus: "dnf" },
  finished: {
    readingProgress: { currentPage: 100, finishedAt: "2026-02-05" },
    readingStatus: "finished",
  },
  not_started: { readingStatus: "not_started" },
  paused: { readingProgress: { currentPage: 100 }, readingStatus: "paused" },
  reading: { readingProgress: { currentPage: 100 }, readingStatus: "reading" },
  rereading: { readingProgress: { currentPage: 100 }, readingStatus: "rereading" },
  want_to_read: { readingStatus: "want_to_read" },
} satisfies Record<ReadingStatus, BookState>;

const READING_STATE_GROUPS = {
  aggregateSources: ["dnf", "finished", "paused", "reading", "rereading"],
  unread: ["not_started", "want_to_read"],
} as const satisfies Record<string, readonly ReadingStatus[]>;

const POSITIONED_FACTS = {
  seeds: [
    { page: 50, title: "Within progress" },
    { page: 101, title: "Past progress" },
    { chapter: "Chapter 3", title: "Chapter only" },
    { title: "No position" },
  ],
  titlesNewestFirst: ["No position", "Chapter only", "Past progress", "Within progress"],
} as const satisfies { seeds: readonly SeedFact[]; titlesNewestFirst: readonly string[] };

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, BooksModule, CharactersModule]);
  app = context.app;
  prisma = app.get(PrismaService);
});

beforeEach(() => {
  context.reset();
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

function aggregatePath(characterId: string): string {
  return `/api/characters/${characterId}/facts`;
}

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function createBook(token: string, seed: BookSeed = {}): Promise<string> {
  const state: BookState = seed.state ?? BOOK_STATES.finished;
  const title = seed.title ?? "Harry Potter";
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "J. K. Rowling" }],
    ownershipStatus: "owned",
    title,
    ...state,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createCharacterInBook(token: string, bookId: string, name: string): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: { importance: "central" },
    character: { name },
    mode: "new",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createSeriesParts(token: string, parts: readonly BookState[]): Promise<string[]> {
  const bookIds: string[] = [];
  let seriesId: Nullable<string> = null;
  for (const [index, part] of parts.entries()) {
    const res = await authed("post", "/api/books", token).send({
      authors: [{ name: "J. K. Rowling" }],
      bookType: "series_part",
      ownershipStatus: "owned",
      partNumber: index + 1,
      title: `Harry Potter part ${index + 1}`,
      ...(seriesId === null ? { newSeries: { name: "Harry Potter" } } : { seriesId }),
      ...part,
    });
    expect(res.status).toBe(HttpStatus.CREATED);
    seriesId = res.body.series.id;
    bookIds.push(res.body.id);
  }
  return bookIds;
}

async function insertFacts(ids: AppearanceIds, facts: readonly SeedFact[]): Promise<void> {
  const appearance = await prisma.bookCharacter.findFirstOrThrow({
    select: { id: true },
    where: ids,
  });
  await prisma.characterFact.createMany({
    data: facts.map((fact, index) => {
      const createdAt = fact.createdAt ?? addMinutes(FIXTURE.seededAt, index + 1);
      return {
        bookCharacterId: appearance.id,
        chapter: fact.chapter,
        createdAt,
        id: fact.id,
        page: fact.page,
        text: fact.text ?? `${fact.title} in detail`,
        title: fact.title,
        updatedAt: createdAt,
      };
    }),
  });
}

async function linkCharacter(token: string, bookId: string, characterId: string): Promise<void> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: { importance: "supporting" },
    characterId,
    mode: "existing",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
}

async function listAggregate(
  token: string,
  characterId: string,
  query: Record<string, number | string> = {},
): Promise<PaginatedCharacterAggregateFacts> {
  const res = await authed("get", aggregatePath(characterId), token).query(query);
  expect(res.status).toBe(HttpStatus.OK);
  return PaginatedCharacterAggregateFactsSchema.parse(res.body);
}

function numberedTitle(number: number): string {
  return `Fact ${String(number).padStart(2, "0")}`;
}

async function seedAppearance(token: string, seed: BookSeed = {}): Promise<AppearanceIds> {
  const bookId = await createBook(token, seed);
  const characterId = await createCharacterInBook(token, bookId, "Harry Potter");
  return { bookId, characterId };
}

async function seedCharacterInBooks(
  token: string,
  books: readonly BookSeed[],
): Promise<{ bookIds: string[]; characterId: string }> {
  const bookIds: string[] = [];
  for (const book of books) {
    bookIds.push(await createBook(token, book));
  }
  const [firstBookId, ...otherBookIds] = bookIds;
  if (firstBookId === undefined) {
    throw new Error("seedCharacterInBooks needs at least one book");
  }
  const characterId = await createCharacterInBook(token, firstBookId, "Harry Potter");
  for (const bookId of otherBookIds) {
    await linkCharacter(token, bookId, characterId);
  }
  return { bookIds, characterId };
}

async function softDeleteBook(token: string, bookId: string): Promise<void> {
  const res = await authed("delete", `/api/books/${bookId}`, token);
  expect(res.status).toBe(HttpStatus.OK);
}

async function softDeleteCharacter(token: string, characterId: string): Promise<void> {
  const preview = await authed("get", `/api/characters/${characterId}/deletion-preview`, token);
  expect(preview.status).toBe(HttpStatus.OK);
  const res = await authed("delete", `/api/characters/${characterId}`, token).query({
    confirm: "true",
    expectedImpact: preview.body.expectedImpact,
  });
  expect(res.status).toBe(HttpStatus.OK);
}

function titlesOf(items: readonly Pick<CharacterAggregateFactView, "title">[]): string[] {
  return items.map((item) => item.title);
}

describe("GET /api/characters/:characterId/facts appearances", () => {
  it("returns an empty page for a character without book appearances", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await authed("post", "/api/characters", accessToken).send({
      character: { name: "Nearly Headless Nick" },
    });
    expect(created.status).toBe(HttpStatus.CREATED);

    const page = await listAggregate(accessToken, created.body.id);

    expect(page.items).toEqual([]);
    expect(page.totalCount).toBe(0);
  });

  it("returns a fact of a single appearance with its book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const ids = await seedAppearance(accessToken, { title: "Chamber of Secrets" });
    await insertFacts(ids, [
      {
        chapter: "Chapter 1",
        createdAt: new Date("2026-01-01T09:01:00.000Z"),
        page: 12,
        text: "Lives under the stairs",
        title: "Home",
      },
    ]);

    const page = await listAggregate(accessToken, ids.characterId);

    expect(page.totalCount).toBe(1);
    expect(page.items).toEqual([
      {
        book: { id: ids.bookId, title: "Chamber of Secrets" },
        chapter: "Chapter 1",
        createdAt: "2026-01-01T09:01:00.000Z",
        id: expect.stringMatching(FIXTURE.uuid),
        page: 12,
        text: "Lives under the stairs",
        title: "Home",
        updatedAt: "2026-01-01T09:01:00.000Z",
      },
    ]);
  });

  it("merges the facts of three appearances into one newest-first page", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { title: "Philosopher's Stone" },
      { title: "Chamber of Secrets" },
      { title: "Prisoner of Azkaban" },
    ]);
    const [stone, chamber, prisoner] = bookIds.map((bookId) => ({ bookId, characterId }));
    if (stone === undefined || chamber === undefined || prisoner === undefined) {
      throw new Error("expected three appearances");
    }
    await insertFacts(stone, [
      { createdAt: addMinutes(FIXTURE.seededAt, 1), title: "Stone early" },
      { createdAt: addMinutes(FIXTURE.seededAt, 4), title: "Stone late" },
    ]);
    await insertFacts(chamber, [
      { createdAt: addMinutes(FIXTURE.seededAt, 2), title: "Chamber early" },
      { createdAt: addMinutes(FIXTURE.seededAt, 5), title: "Chamber late" },
    ]);
    await insertFacts(prisoner, [
      { createdAt: addMinutes(FIXTURE.seededAt, 3), title: "Prisoner early" },
      { createdAt: addMinutes(FIXTURE.seededAt, 6), title: "Prisoner late" },
    ]);

    const page = await listAggregate(accessToken, characterId);

    expect(page.totalCount).toBe(6);
    expect(page.items.map((item) => [item.title, item.book.title])).toEqual([
      ["Prisoner late", "Prisoner of Azkaban"],
      ["Chamber late", "Chamber of Secrets"],
      ["Stone late", "Philosopher's Stone"],
      ["Prisoner early", "Prisoner of Azkaban"],
      ["Chamber early", "Chamber of Secrets"],
      ["Stone early", "Philosopher's Stone"],
    ]);
  });

  it("breaks a createdAt tie across books by id descending", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { title: "Goblet of Fire" },
      { title: "Order of the Phoenix" },
    ]);
    const [goblet, order] = bookIds.map((bookId) => ({ bookId, characterId }));
    if (goblet === undefined || order === undefined) {
      throw new Error("expected two appearances");
    }
    const tieAt = addMinutes(FIXTURE.seededAt, 10);
    await insertFacts(goblet, [
      { createdAt: tieAt, id: FIXTURE.factIds.laterTie, title: "Later id" },
      { createdAt: addMinutes(FIXTURE.seededAt, 1), title: "Oldest" },
    ]);
    await insertFacts(order, [
      { createdAt: tieAt, id: FIXTURE.factIds.earlierTie, title: "Earlier id" },
    ]);

    const page = await listAggregate(accessToken, characterId);

    expect(titlesOf(page.items)).toEqual(["Later id", "Earlier id", "Oldest"]);
  });
});

describe("GET /api/characters/:characterId/facts across reading states", () => {
  it.each(READING_STATE_GROUPS.aggregateSources)(
    "lists every fact of a %s book with a known page, past progress included",
    async (status) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const ids = await seedAppearance(accessToken, { state: BOOK_STATES[status] });
      await insertFacts(ids, POSITIONED_FACTS.seeds);

      const page = await listAggregate(accessToken, ids.characterId);

      expect(titlesOf(page.items)).toEqual(POSITIONED_FACTS.titlesNewestFirst);
      expect(page.totalCount).toBe(4);
    },
  );

  it.each(READING_STATE_GROUPS.unread)(
    "leaves every fact of a %s book out of the aggregate list and its count",
    async (status) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const ids = await seedAppearance(accessToken, { state: BOOK_STATES[status] });
      await insertFacts(ids, POSITIONED_FACTS.seeds);

      const page = await listAggregate(accessToken, ids.characterId);

      expect(page.items).toEqual([]);
      expect(page.totalCount).toBe(0);
    },
  );

  it.each(ReadingStatusSchema.options)(
    "lists every fact of a %s book picked by bookId, past progress included",
    async (status) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const ids = await seedAppearance(accessToken, { state: BOOK_STATES[status] });
      await insertFacts(ids, POSITIONED_FACTS.seeds);

      const page = await listAggregate(accessToken, ids.characterId, { bookId: ids.bookId });

      expect(titlesOf(page.items)).toEqual(POSITIONED_FACTS.titlesNewestFirst);
      expect(page.totalCount).toBe(4);
    },
  );

  it("keeps a begun book without a known page out of the aggregate but lists it by bookId", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { state: BOOK_STATES.finished, title: "Philosopher's Stone" },
      { state: { readingStatus: "reading" }, title: "Chamber of Secrets" },
    ]);
    const [stone, chamber] = bookIds;
    if (stone === undefined || chamber === undefined) {
      throw new Error("expected two books");
    }
    await insertFacts({ bookId: stone, characterId }, [{ title: "Finished book fact" }]);
    await insertFacts({ bookId: chamber, characterId }, [{ page: 1, title: "Unknown page fact" }]);

    const aggregate = await listAggregate(accessToken, characterId);
    const picked = await listAggregate(accessToken, characterId, { bookId: chamber });

    expect(titlesOf(aggregate.items)).toEqual(["Finished book fact"]);
    expect(aggregate.totalCount).toBe(1);
    expect(titlesOf(picked.items)).toEqual(["Unknown page fact"]);
    expect(picked.totalCount).toBe(1);
  });

  it("leaves out the facts of a later series part that is not started", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const [firstPartId, secondPartId] = await createSeriesParts(accessToken, [
      BOOK_STATES.reading,
      BOOK_STATES.not_started,
    ]);
    if (firstPartId === undefined || secondPartId === undefined) {
      throw new Error("expected two series parts");
    }
    const characterId = await createCharacterInBook(accessToken, firstPartId, "Harry Potter");
    await linkCharacter(accessToken, secondPartId, characterId);
    await insertFacts({ bookId: firstPartId, characterId }, [
      { createdAt: addMinutes(FIXTURE.seededAt, 1), page: 50, title: "Part 1 fact" },
    ]);
    await insertFacts({ bookId: secondPartId, characterId }, [
      { createdAt: addMinutes(FIXTURE.seededAt, 2), page: 50, title: "Part 2 fact" },
    ]);

    const page = await listAggregate(accessToken, characterId);

    expect(titlesOf(page.items)).toEqual(["Part 1 fact"]);
    expect(page.totalCount).toBe(1);
  });

  it("matches no fact of a not started book in the aggregate search", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { state: BOOK_STATES.finished, title: "Prisoner of Azkaban" },
      { state: BOOK_STATES.not_started, title: "Deathly Hallows" },
    ]);
    const [prisoner, hallows] = bookIds;
    if (prisoner === undefined || hallows === undefined) {
      throw new Error("expected two books");
    }
    await insertFacts({ bookId: prisoner, characterId }, [{ title: "Patronus lesson" }]);
    await insertFacts({ bookId: hallows, characterId }, [{ title: "Patronus doe" }]);

    const page = await listAggregate(accessToken, characterId, { q: "patronus" });

    expect(titlesOf(page.items)).toEqual(["Patronus lesson"]);
    expect(page.totalCount).toBe(1);
  });

  it("returns the facts of eight appearances in one response", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const titles = Array.from({ length: 8 }, (_, index) => `Volume ${index + 1}`);
    const { bookIds, characterId } = await seedCharacterInBooks(
      accessToken,
      titles.map((title) => ({ title })),
    );
    for (const [index, bookId] of bookIds.entries()) {
      await insertFacts({ bookId, characterId }, [
        {
          createdAt: addMinutes(FIXTURE.seededAt, index + 1),
          title: `Fact of volume ${index + 1}`,
        },
      ]);
    }

    const page = await listAggregate(accessToken, characterId);

    expect(page.totalCount).toBe(8);
    expect(page.items.map((item) => item.book.title)).toEqual([...titles].reverse());
  });
});

describe("GET /api/characters/:characterId/facts search", () => {
  it("matches the title and the text case-insensitively across books", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { title: "Chamber of Secrets" },
      { title: "Half-Blood Prince" },
    ]);
    const [chamber, prince] = bookIds;
    if (chamber === undefined || prince === undefined) {
      throw new Error("expected two books");
    }
    await insertFacts({ bookId: chamber, characterId }, [
      { title: "Basilisk in the pipes" },
      { title: "Quidditch final" },
    ]);
    await insertFacts({ bookId: prince, characterId }, [
      { text: "Keeps a BASILISK fang", title: "Ministry raid" },
    ]);

    const page = await listAggregate(accessToken, characterId, { q: "basilisk" });

    expect(titlesOf(page.items).sort()).toEqual(["Basilisk in the pipes", "Ministry raid"]);
    expect(page.totalCount).toBe(2);
  });

  it.each([
    { decoy: "Loyal 1000 times", match: "Loyal 100% of the time", q: "0%" },
    { decoy: "Uses snakeXcase names", match: "Uses snake_case names", q: "snake_case" },
  ])("treats $q literally", async ({ decoy, match, q }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const ids = await seedAppearance(accessToken);
    await insertFacts(ids, [{ title: match }, { title: decoy }]);

    const page = await listAggregate(accessToken, ids.characterId, { q });

    expect(titlesOf(page.items)).toEqual([match]);
    expect(page.totalCount).toBe(1);
  });

  it("finds facts past the current page and facts without a page, newest first", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const ids = await seedAppearance(accessToken, { state: BOOK_STATES.reading });
    await insertFacts(ids, [
      { page: 50, title: "Basilisk rumour" },
      { page: 150, title: "Basilisk unmasked" },
      { chapter: "Chapter 17", title: "Basilisk lair" },
    ]);

    const page = await listAggregate(accessToken, ids.characterId, { q: "basilisk" });

    expect(titlesOf(page.items)).toEqual(["Basilisk lair", "Basilisk unmasked", "Basilisk rumour"]);
    expect(page.totalCount).toBe(3);
  });
});

describe("GET /api/characters/:characterId/facts pagination", () => {
  it("pages through the facts of two books without duplicates or gaps", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { title: "Goblet of Fire" },
      { title: "Deathly Hallows" },
    ]);
    const [goblet, hallows] = bookIds;
    if (goblet === undefined || hallows === undefined) {
      throw new Error("expected two books");
    }
    const numbered = Array.from({ length: 25 }, (_, index) => ({
      createdAt: addMinutes(FIXTURE.seededAt, index + 1),
      title: numberedTitle(index + 1),
    }));
    await insertFacts(
      { bookId: goblet, characterId },
      numbered.filter((_, index) => index % 2 === 0),
    );
    await insertFacts(
      { bookId: hallows, characterId },
      numbered.filter((_, index) => index % 2 === 1),
    );

    const pages = [
      await listAggregate(accessToken, characterId, { pageNumber: 1, pageSize: 10 }),
      await listAggregate(accessToken, characterId, { pageNumber: 2, pageSize: 10 }),
      await listAggregate(accessToken, characterId, { pageNumber: 3, pageSize: 10 }),
    ];

    const newestFirst = Array.from({ length: 25 }, (_, index) => numberedTitle(25 - index));
    expect(pages.map((page) => titlesOf(page.items))).toEqual([
      newestFirst.slice(0, 10),
      newestFirst.slice(10, 20),
      newestFirst.slice(20),
    ]);
    expect(new Set(pages.flatMap((page) => page.items.map((item) => item.id))).size).toBe(25);
    expect(pages.map((page) => [page.totalCount, page.pagesCount])).toEqual([
      [25, 3],
      [25, 3],
      [25, 3],
    ]);
  });

  it.each([
    { field: "pageSize", query: { pageSize: 21 } },
    { field: "bookId", query: { bookId: "not-a-uuid" } },
  ])("rejects an invalid $field with 400", async ({ field, query }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const ids = await seedAppearance(accessToken);

    const res = await authed("get", aggregatePath(ids.characterId), accessToken).query(query);

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field })]),
    );
  });
});

describe("GET /api/characters/:characterId/facts book filter", () => {
  it("limits the list to the facts of one book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { title: "Order of the Phoenix" },
      { title: "Half-Blood Prince" },
    ]);
    const [phoenix, prince] = bookIds;
    if (phoenix === undefined || prince === undefined) {
      throw new Error("expected two books");
    }
    await insertFacts({ bookId: phoenix, characterId }, [{ title: "Joins the Order" }]);
    await insertFacts({ bookId: prince, characterId }, [{ title: "Takes private lessons" }]);

    const page = await listAggregate(accessToken, characterId, { bookId: prince });

    expect(page.items.map((item) => [item.title, item.book.id])).toEqual([
      ["Takes private lessons", prince],
    ]);
    expect(page.totalCount).toBe(1);
  });

  it("lists the facts of a linked book that is only wanted", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { title: "Philosopher's Stone" },
      { state: BOOK_STATES.want_to_read, title: "Cursed Child" },
    ]);
    const [stone, cursed] = bookIds;
    if (stone === undefined || cursed === undefined) {
      throw new Error("expected two books");
    }
    await insertFacts({ bookId: stone, characterId }, [{ title: "From another book" }]);
    await insertFacts({ bookId: cursed, characterId }, [{ page: 1, title: "Not yet read" }]);

    const page = await listAggregate(accessToken, characterId, { bookId: cursed });

    expect(titlesOf(page.items)).toEqual(["Not yet read"]);
    expect(page.totalCount).toBe(1);
  });

  const UNREACHABLE_BOOKS: BookSeedCase[] = [
    {
      label: "a book of the reader the character does not appear in",
      seedBook: (token) => createBook(token, { title: "Fantastic Beasts" }),
    },
    {
      label: "a book in the trash",
      seedBook: async (token, characterId) => {
        const bookId = await createBook(token, { title: "Tales of Beedle the Bard" });
        await linkCharacter(token, bookId, characterId);
        await insertFacts({ bookId, characterId }, [{ title: "Trashed with its book" }]);
        await softDeleteBook(token, bookId);
        return bookId;
      },
    },
    {
      label: "another reader's book",
      seedBook: async () => {
        const stranger = await context.registerVerifyAndLogin();
        return createBook(stranger.accessToken, { title: "Quidditch Through the Ages" });
      },
    },
    { label: "an unknown book id", seedBook: () => Promise.resolve(FIXTURE.missingId) },
  ];

  it.each(UNREACHABLE_BOOKS)("answers 404 for $label", async ({ seedBook }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const ids = await seedAppearance(accessToken);
    await insertFacts(ids, [{ title: "Visible fact" }]);
    const bookId = await seedBook(accessToken, ids.characterId);

    const res = await authed("get", aggregatePath(ids.characterId), accessToken).query({ bookId });

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.body).toMatchObject({ code: FIXTURE.characterNotFoundCode });
  });
});

describe("GET /api/characters/:characterId/facts ownership", () => {
  it("rejects a request without a token", async () => {
    const res = await request(app.getHttpServer()).get(aggregatePath(FIXTURE.missingId));

    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });

  const UNREACHABLE_CHARACTERS: CharacterSeedCase[] = [
    {
      label: "another reader's character",
      seedCharacter: async () => {
        const stranger = await context.registerVerifyAndLogin();
        const ids = await seedAppearance(stranger.accessToken);
        await insertFacts(ids, [{ title: "Stranger's fact" }]);
        return ids.characterId;
      },
    },
    {
      label: "a character in the trash",
      seedCharacter: async (token) => {
        const ids = await seedAppearance(token);
        await insertFacts(ids, [{ title: "Trashed with its character" }]);
        await softDeleteCharacter(token, ids.characterId);
        return ids.characterId;
      },
    },
    { label: "an unknown character id", seedCharacter: () => Promise.resolve(FIXTURE.missingId) },
  ];

  it.each(UNREACHABLE_CHARACTERS)("answers 404 for $label", async ({ seedCharacter }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const characterId = await seedCharacter(accessToken);

    const res = await authed("get", aggregatePath(characterId), accessToken);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.body).toMatchObject({ code: FIXTURE.characterNotFoundCode });
  });

  it("leaves out the facts of a book in the trash", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookIds, characterId } = await seedCharacterInBooks(accessToken, [
      { title: "Prisoner of Azkaban" },
      { title: "Goblet of Fire" },
    ]);
    const [prisoner, goblet] = bookIds;
    if (prisoner === undefined || goblet === undefined) {
      throw new Error("expected two books");
    }
    await insertFacts({ bookId: prisoner, characterId }, [{ title: "Rides a hippogriff" }]);
    await insertFacts({ bookId: goblet, characterId }, [{ title: "Faces a dragon" }]);
    await softDeleteBook(accessToken, goblet);

    const page = await listAggregate(accessToken, characterId);

    expect(titlesOf(page.items)).toEqual(["Rides a hippogriff"]);
    expect(page.totalCount).toBe(1);
  });
});

describe("book-scoped facts next to the aggregate list", () => {
  it("lists a fact past progress on the book route and in the aggregate list", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const ids = await seedAppearance(accessToken, { state: BOOK_STATES.reading });
    const bookFactsPath = `/api/books/${ids.bookId}/characters/${ids.characterId}/facts`;

    const created = await authed("post", bookFactsPath, accessToken).send({
      page: 150,
      text: "Learns the truth about Sirius",
      title: "Ahead of the reader",
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    const bookScoped = await authed("get", bookFactsPath, accessToken);
    expect(bookScoped.status).toBe(HttpStatus.OK);
    expect(titlesOf(PaginatedCharacterFactsSchema.parse(bookScoped.body).items)).toEqual([
      "Ahead of the reader",
    ]);

    const aggregate = await listAggregate(accessToken, ids.characterId);

    expect(titlesOf(aggregate.items)).toEqual(["Ahead of the reader"]);
    expect(aggregate.totalCount).toBe(1);
  });
});
