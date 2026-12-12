import type { BookNotesFacetsView, NoteView, Paginator } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { BookNotesFacetsViewSchema, PaginatedNotesSchema } from "@app/shared";
import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../../characters/characters.module.js";
import { SeriesModule } from "../../series/series.module.js";
import { NotesModule } from "../notes.module.js";

type BookState = {
  body: Record<string, unknown>;
  storedCurrentPage?: number;
};

type HubArchive = {
  books: { finished: string; reading: string };
  cast: { daemon: string; rhaenyra: string };
  token: string;
};

type NoteSeed = Record<string, unknown>;

type Query = Record<string, string>;

type QuickFilterCase = {
  expected: string[];
  filter: keyof BookNotesFacetsView["quickCounts"];
};

type SelfExcludedFacetCase = {
  expected: (archive: HubArchive) => unknown[];
  facet: "books" | "categories" | "characters";
  filter: (archive: HubArchive) => Query;
};

type VisibilityCase = { expected: string[]; label: string; state: BookState };

const ROUTES = {
  archive: "/api/notes/books",
  facets: "/api/notes/books/facets",
} as const;

const FIXTURE = {
  author: "George R. R. Martin",
  missingCharacterId: "99999999-9999-4999-8999-999999999999",
  positionTexts: {
    above: "Above progress",
    at: "At progress",
    below: "Below progress",
    chapterOnly: "Chapter only",
    noPosition: "No position",
  },
  titles: { finished: "Fire and Blood", reading: "The Rogue Prince" },
} as const;

const BOOK_STATES = {
  dnf: { body: { readingProgress: { currentPage: 100 }, readingStatus: "dnf" } },
  finished: {
    body: {
      readingProgress: { currentPage: 100, finishedAt: "2026-02-05" },
      readingStatus: "finished",
    },
  },
  notStarted: { body: { readingStatus: "not_started" }, storedCurrentPage: 100 },
  paused: { body: { readingProgress: { currentPage: 100 }, readingStatus: "paused" } },
  reading: { body: { readingProgress: { currentPage: 100 }, readingStatus: "reading" } },
  readingWithoutPage: { body: { readingStatus: "reading" } },
  rereading: { body: { readingProgress: { currentPage: 100 }, readingStatus: "rereading" } },
  wantToRead: { body: { readingStatus: "want_to_read" }, storedCurrentPage: 100 },
} satisfies Record<string, BookState>;

const POSITIONED_NOTES: NoteSeed[] = [
  { page: 99, text: FIXTURE.positionTexts.below },
  { page: 100, text: FIXTURE.positionTexts.at },
  { page: 101, text: FIXTURE.positionTexts.above },
  { chapter: "Chapter 3", text: FIXTURE.positionTexts.chapterOnly },
  { text: FIXTURE.positionTexts.noPosition },
  { isSpoiler: true, page: 10, text: "Spoiler before progress" },
];

const VISIBLE_TEXTS = {
  everyPosition: [
    FIXTURE.positionTexts.above,
    FIXTURE.positionTexts.at,
    FIXTURE.positionTexts.below,
    FIXTURE.positionTexts.chapterOnly,
    FIXTURE.positionTexts.noPosition,
  ],
  none: [],
  upToProgress: [FIXTURE.positionTexts.at, FIXTURE.positionTexts.below],
} satisfies Record<string, string[]>;

const HUB_TEXTS = {
  aheadOfProgress: "Dragonstone betrayal",
  chapterOnly: "Dragonstone siege",
  finishedSpoiler: "Dragonstone falls",
  finishedVisible: "Dragonstone council",
  readingVisible: "Dragonstone arrival",
} as const;

const READER_SAFE_HUB_TEXTS = [HUB_TEXTS.readingVisible, HUB_TEXTS.finishedVisible];

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext([
    AuthModule,
    BooksModule,
    SeriesModule,
    CharactersModule,
    NotesModule,
  ]);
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

async function archive(token: string, query: Query): Promise<Paginator<NoteView>> {
  const res = await authed("get", ROUTES.archive, token).query(query);
  expect(res.status).toBe(HttpStatus.OK);
  return PaginatedNotesSchema.parse(res.body);
}

function authed(method: "delete" | "get" | "post", path: string, token: string): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function createBook(
  token: string,
  { state, title }: { state: BookState; title: string },
): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: FIXTURE.author }],
    ownershipStatus: "owned",
    title,
    ...state.body,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  const bookId: string = res.body.id;
  if (state.storedCurrentPage !== undefined) {
    await prisma.bookReadingProgress.upsert({
      create: { bookId, currentPage: state.storedCurrentPage },
      update: { currentPage: state.storedCurrentPage },
      where: { bookId },
    });
  }
  return bookId;
}

async function createCharacterInBook(token: string, bookId: string, name: string): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: { importance: "supporting" },
    character: { name },
    mode: "new",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createNote(token: string, bookId: string, note: NoteSeed): Promise<void> {
  const res = await authed("post", `/api/books/${bookId}/notes`, token).send(note);
  expect(res.status).toBe(HttpStatus.CREATED);
}

function expectSameMembers(actual: readonly unknown[], expected: readonly unknown[]): void {
  expect(actual).toHaveLength(expected.length);
  expect(actual).toEqual(expect.arrayContaining([...expected]));
}

async function facets(token: string, query: Query): Promise<BookNotesFacetsView> {
  const res = await authed("get", ROUTES.facets, token).query(query);
  expect(res.status).toBe(HttpStatus.OK);
  return BookNotesFacetsViewSchema.parse(res.body);
}

async function linkToBook(token: string, bookId: string, characterId: string): Promise<void> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: { importance: "supporting" },
    characterId,
    mode: "existing",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
}

function readerSafeScope(characterId: string): Query {
  return { contextCharacterId: characterId, readerSafe: "true" };
}

async function seedHubArchive(): Promise<HubArchive> {
  const { accessToken } = await context.registerVerifyAndLogin();
  const finished = await createBook(accessToken, {
    state: BOOK_STATES.finished,
    title: FIXTURE.titles.finished,
  });
  const reading = await createBook(accessToken, {
    state: BOOK_STATES.reading,
    title: FIXTURE.titles.reading,
  });
  const rhaenyra = await createCharacterInBook(accessToken, finished, "Rhaenyra");
  const daemon = await createCharacterInBook(accessToken, finished, "Daemon");
  await linkToBook(accessToken, reading, rhaenyra);
  await linkToBook(accessToken, reading, daemon);

  await createNote(accessToken, finished, {
    category: "characters",
    characterIds: [rhaenyra, daemon],
    isFavorite: true,
    page: 300,
    text: HUB_TEXTS.finishedVisible,
  });
  await createNote(accessToken, finished, {
    category: "plot",
    characterIds: [rhaenyra, daemon],
    isFavorite: true,
    isPinned: true,
    isSpoiler: true,
    text: HUB_TEXTS.finishedSpoiler,
  });
  await createNote(accessToken, reading, {
    category: "plot",
    characterIds: [rhaenyra],
    isPinned: true,
    page: 50,
    text: HUB_TEXTS.readingVisible,
  });
  await createNote(accessToken, reading, {
    category: "characters",
    characterIds: [rhaenyra, daemon],
    isFavorite: true,
    page: 150,
    text: HUB_TEXTS.aheadOfProgress,
  });
  await createNote(accessToken, reading, {
    category: "plot",
    chapter: "Chapter 9",
    characterIds: [rhaenyra, daemon],
    isPinned: true,
    text: HUB_TEXTS.chapterOnly,
  });

  return {
    books: { finished, reading },
    cast: { daemon, rhaenyra },
    token: accessToken,
  };
}

function textsOf(page: Paginator<NoteView>): string[] {
  return page.items.map((note) => note.text).sort();
}

describe("readerSafe query validation", () => {
  it.each([ROUTES.archive, ROUTES.facets])(
    "rejects readerSafe without contextCharacterId on %s",
    async (path) => {
      const { accessToken } = await context.registerVerifyAndLogin();

      const res = await authed("get", path, accessToken).query({ readerSafe: "true" });

      expect(res.status).toBe(HttpStatus.BAD_REQUEST);
      expect(res.body.errorsMessages).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: "readerSafe" })]),
      );
    },
  );
});

describe("GET /api/notes/books readerSafe visibility", () => {
  const VISIBILITY_MATRIX: VisibilityCase[] = [
    {
      expected: VISIBLE_TEXTS.everyPosition,
      label: "keeps every non-spoiler note of a finished book",
      state: BOOK_STATES.finished,
    },
    {
      expected: VISIBLE_TEXTS.everyPosition,
      label: "keeps every non-spoiler note of a reread book",
      state: BOOK_STATES.rereading,
    },
    {
      expected: VISIBLE_TEXTS.upToProgress,
      label: "keeps a reading book's notes up to and including the current page",
      state: BOOK_STATES.reading,
    },
    {
      expected: VISIBLE_TEXTS.upToProgress,
      label: "treats a paused book like a reading one",
      state: BOOK_STATES.paused,
    },
    {
      expected: VISIBLE_TEXTS.upToProgress,
      label: "treats a dnf book like a reading one",
      state: BOOK_STATES.dnf,
    },
    {
      expected: VISIBLE_TEXTS.none,
      label: "hides every note of a reading book without a current page",
      state: BOOK_STATES.readingWithoutPage,
    },
    {
      expected: VISIBLE_TEXTS.none,
      label: "hides every note of a not started book even with a stored page",
      state: BOOK_STATES.notStarted,
    },
    {
      expected: VISIBLE_TEXTS.none,
      label: "hides every note of a want-to-read book even with a stored page",
      state: BOOK_STATES.wantToRead,
    },
  ];

  it.each(VISIBILITY_MATRIX)("$label", async ({ expected, state }) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, { state, title: FIXTURE.titles.finished });
    const rhaenyra = await createCharacterInBook(accessToken, bookId, "Rhaenyra");
    for (const note of POSITIONED_NOTES) {
      await createNote(accessToken, bookId, { ...note, characterIds: [rhaenyra] });
    }

    const page = await archive(accessToken, readerSafeScope(rhaenyra));

    expect(textsOf(page)).toEqual(expected);
    expect(page.totalCount).toBe(expected.length);
  });

  it("hides a reading second part while the first part is the last finished one", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const first = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: FIXTURE.author }],
      bookType: "series_part",
      newSeries: { name: "A Song of Ice and Fire" },
      ownershipStatus: "owned",
      partNumber: 1,
      title: "A Game of Thrones",
      ...BOOK_STATES.finished.body,
    });
    expect(first.status).toBe(HttpStatus.CREATED);
    const second = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: FIXTURE.author }],
      bookType: "series_part",
      ownershipStatus: "owned",
      partNumber: 2,
      seriesId: first.body.series.id,
      title: "A Clash of Kings",
      ...BOOK_STATES.reading.body,
    });
    expect(second.status).toBe(HttpStatus.CREATED);
    const arya = await createCharacterInBook(accessToken, first.body.id, "Arya");
    await linkToBook(accessToken, second.body.id, arya);
    await createNote(accessToken, first.body.id, {
      characterIds: [arya],
      page: 400,
      text: "Part 1 ending",
    });
    await createNote(accessToken, second.body.id, {
      characterIds: [arya],
      page: 10,
      text: "Part 2 opening",
    });

    const page = await archive(accessToken, readerSafeScope(arya));

    expect(textsOf(page)).toEqual(["Part 1 ending"]);
    expect(page.totalCount).toBe(1);
  });
});

describe("readerSafe list, counts, search and facets agree", () => {
  const QUICK_FILTERS: QuickFilterCase[] = [
    { expected: READER_SAFE_HUB_TEXTS, filter: "all" },
    { expected: [HUB_TEXTS.finishedVisible], filter: "favorite" },
    { expected: [HUB_TEXTS.readingVisible], filter: "pinned" },
    { expected: READER_SAFE_HUB_TEXTS, filter: "no_spoiler" },
    { expected: [], filter: "with_spoiler" },
  ];

  it.each(QUICK_FILTERS)("lists exactly the $filter quick count", async ({ expected, filter }) => {
    const hub = await seedHubArchive();
    const scope = readerSafeScope(hub.cast.rhaenyra);

    const page = await archive(hub.token, { ...scope, filter });
    const counts = await facets(hub.token, scope);

    expect(textsOf(page)).toEqual(expected);
    expect(page.totalCount).toBe(expected.length);
    expect(counts.quickCounts[filter]).toBe(expected.length);
  });

  it("counts only reader-safe notes in every facet", async () => {
    const hub = await seedHubArchive();

    const result = await facets(hub.token, readerSafeScope(hub.cast.rhaenyra));

    expect(result.quickCounts).toEqual({
      all: 2,
      favorite: 1,
      no_spoiler: 2,
      pinned: 1,
      with_spoiler: 0,
    });
    expectSameMembers(result.books, [
      { count: 1, id: hub.books.finished, title: FIXTURE.titles.finished },
      { count: 1, id: hub.books.reading, title: FIXTURE.titles.reading },
    ]);
    expectSameMembers(result.categories, [
      { category: "characters", count: 1 },
      { category: "plot", count: 1 },
    ]);
    expect(result.characters).toEqual([{ count: 1, id: hub.cast.daemon, name: "Daemon" }]);
    expect(result.authors).toEqual([{ count: 2, id: expect.any(String), name: FIXTURE.author }]);
    expect(result.customCategories).toEqual([]);
  });

  it.each([
    { expected: READER_SAFE_HUB_TEXTS, search: "dragonstone" },
    { expected: [], search: "betrayal" },
    { expected: [], search: "falls" },
    { expected: [], search: "siege" },
  ])("searches $search only among reader-safe notes", async ({ expected, search }) => {
    const hub = await seedHubArchive();
    const scope = { ...readerSafeScope(hub.cast.rhaenyra), search };

    const page = await archive(hub.token, scope);
    const counts = await facets(hub.token, scope);

    expect(textsOf(page)).toEqual(expected);
    expect(page.totalCount).toBe(expected.length);
    expect(counts.quickCounts.all).toBe(expected.length);
    expect(counts.books.reduce((total, book) => total + book.count, 0)).toBe(expected.length);
  });

  const SELF_EXCLUDED_FACETS: SelfExcludedFacetCase[] = [
    {
      expected: (hub) => [
        { count: 1, id: hub.books.finished, title: FIXTURE.titles.finished },
        { count: 1, id: hub.books.reading, title: FIXTURE.titles.reading },
      ],
      facet: "books",
      filter: (hub) => ({ book: hub.books.reading }),
    },
    {
      expected: () => [
        { category: "characters", count: 1 },
        { category: "plot", count: 1 },
      ],
      facet: "categories",
      filter: () => ({ category: "characters" }),
    },
    {
      expected: (hub) => [{ count: 1, id: hub.cast.daemon, name: "Daemon" }],
      facet: "characters",
      filter: (hub) => ({ character: hub.cast.daemon }),
    },
  ];

  it.each(SELF_EXCLUDED_FACETS)(
    "keeps the reader-safe scope in the $facet facet while its own filter is set",
    async ({ expected, facet, filter }) => {
      const hub = await seedHubArchive();

      const result = await facets(hub.token, {
        ...readerSafeScope(hub.cast.rhaenyra),
        ...filter(hub),
      });

      expect(result[facet]).toHaveLength(expected(hub).length);
      expectSameMembers(result[facet], expected(hub));
    },
  );

  it("lists only the reader-safe notes of the filtered book", async () => {
    const hub = await seedHubArchive();

    const page = await archive(hub.token, {
      ...readerSafeScope(hub.cast.rhaenyra),
      book: hub.books.reading,
    });

    expect(textsOf(page)).toEqual([HUB_TEXTS.readingVisible]);
    expect(page.totalCount).toBe(1);
  });
});

describe("readerSafe ownership", () => {
  it.each([
    {
      label: "another reader's character",
      seedCharacter: async (): Promise<string> => {
        const stranger = await context.registerVerifyAndLogin();
        const bookId = await createBook(stranger.accessToken, {
          state: BOOK_STATES.finished,
          title: "A Stranger's Shelf",
        });
        const mysaria = await createCharacterInBook(stranger.accessToken, bookId, "Mysaria");
        await createNote(stranger.accessToken, bookId, {
          characterIds: [mysaria],
          page: 1,
          text: "Stranger's note",
        });
        return mysaria;
      },
    },
    {
      label: "an unknown character id",
      seedCharacter: (): Promise<string> => Promise.resolve(FIXTURE.missingCharacterId),
    },
  ])("returns no notes and no counts for $label", async ({ seedCharacter }) => {
    const hub = await seedHubArchive();
    const scope = readerSafeScope(await seedCharacter());

    const page = await archive(hub.token, scope);
    const counts = await facets(hub.token, scope);

    expect(page.items).toEqual([]);
    expect(page.totalCount).toBe(0);
    expect(counts.quickCounts.all).toBe(0);
    expect(counts.books).toEqual([]);
  });
});

describe("GET /api/notes/books without readerSafe", () => {
  it.each<{ label: string; optIn: Query }>([
    { label: "absent", optIn: {} },
    { label: "false", optIn: { readerSafe: "false" } },
  ])(
    "still returns spoiler and unread notes of the context character with readerSafe $label",
    async ({ optIn }) => {
      const hub = await seedHubArchive();

      const page = await archive(hub.token, { contextCharacterId: hub.cast.rhaenyra, ...optIn });

      expect(textsOf(page)).toEqual(
        [
          HUB_TEXTS.aheadOfProgress,
          HUB_TEXTS.chapterOnly,
          HUB_TEXTS.finishedSpoiler,
          HUB_TEXTS.finishedVisible,
          HUB_TEXTS.readingVisible,
        ].sort(),
      );
    },
  );
});
