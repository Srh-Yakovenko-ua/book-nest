import type { BookNotesFacetsView, NoteView, Paginator, ReadingStatus } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { BookNotesFacetsViewSchema, PaginatedNotesSchema } from "@app/shared";
import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../../characters/characters.module.js";
import { SeriesModule } from "../../series/series.module.js";
import { NotesModule } from "../notes.module.js";

type BookState = Record<string, unknown>;

type HubArchive = {
  books: { finished: string; reading: string };
  rhaenyra: string;
  token: string;
};

type NoteSeed = Record<string, unknown>;

type Query = Record<string, string | string[]>;

const ROUTES = {
  archive: "/api/notes/books",
  facets: "/api/notes/books/facets",
} as const;

const FIXTURE = {
  author: "George R. R. Martin",
  titles: { finished: "Fire and Blood", reading: "The Rogue Prince" },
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

const SOURCE_ELIGIBILITY = {
  eligible: ["dnf", "finished", "paused", "reading", "rereading"],
  ineligible: ["not_started", "want_to_read"],
} as const satisfies Record<string, readonly ReadingStatus[]>;

const HUB_TEXTS = {
  anotherCharacter: "Caraxes takes flight",
  finishedSpoiler: "Dragonstone falls",
  finishedVisible: "Dragonstone council",
  readingPastProgress: "Dragonstone betrayal",
  readingWithinProgress: "Dragonstone arrival",
  readingWithoutPage: "Dragonstone siege",
} as const;

let context: AuthTestContext;
let app: INestApplication;

beforeAll(async () => {
  context = await createAuthTestContext([
    AuthModule,
    BooksModule,
    SeriesModule,
    CharactersModule,
    NotesModule,
  ]);
  app = context.app;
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
    ...state,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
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

async function createNote(token: string, bookId: string, note: NoteSeed): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/notes`, token).send(note);
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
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

async function moveToTrash(token: string, path: string): Promise<void> {
  const res = await authed("delete", path, token);
  expect(res.status).toBe(HttpStatus.OK);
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
  await linkToBook(accessToken, reading, rhaenyra);
  const daemon = await createCharacterInBook(accessToken, reading, "Daemon");

  await createNote(accessToken, finished, {
    category: "characters",
    characterIds: [rhaenyra],
    isFavorite: true,
    page: 300,
    text: HUB_TEXTS.finishedVisible,
  });
  await createNote(accessToken, finished, {
    category: "plot",
    characterIds: [rhaenyra],
    isFavorite: true,
    isPinned: true,
    isSpoiler: true,
    text: HUB_TEXTS.finishedSpoiler,
  });
  await createNote(accessToken, reading, {
    category: "plot",
    characterIds: [rhaenyra],
    page: 50,
    text: HUB_TEXTS.readingWithinProgress,
  });
  await createNote(accessToken, reading, {
    category: "characters",
    characterIds: [rhaenyra],
    isFavorite: true,
    page: 150,
    text: HUB_TEXTS.readingPastProgress,
  });
  await createNote(accessToken, reading, {
    category: "plot",
    chapter: "Chapter 9",
    characterIds: [rhaenyra],
    isPinned: true,
    text: HUB_TEXTS.readingWithoutPage,
  });
  await createNote(accessToken, reading, {
    category: "plot",
    characterIds: [daemon],
    isFavorite: true,
    isPinned: true,
    page: 50,
    text: HUB_TEXTS.anotherCharacter,
  });

  return { books: { finished, reading }, rhaenyra, token: accessToken };
}

function staleClientQuery(query: Query): Query {
  return { ...query, readerSafe: "true" };
}

function textsOf(page: Paginator<NoteView>): string[] {
  return page.items.map((note) => note.text).sort();
}

describe("GET /api/notes/books character scope", () => {
  it.each(SOURCE_ELIGIBILITY.eligible)(
    "lists every linked note of a %s book read to a known page, to a stale client too",
    async (status) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const bookId = await createBook(accessToken, {
        state: BOOK_STATES[status],
        title: FIXTURE.titles.reading,
      });
      const rhaenyra = await createCharacterInBook(accessToken, bookId, "Rhaenyra");
      const characterIds = [rhaenyra];
      await createNote(accessToken, bookId, { characterIds, text: "No page" });
      await createNote(accessToken, bookId, { characterIds, page: 101, text: "Past progress" });
      await createNote(accessToken, bookId, {
        characterIds,
        isSpoiler: true,
        page: 10,
        text: "Spoiler",
      });
      const scope = { contextCharacterId: rhaenyra };

      const page = await archive(accessToken, scope);
      const stalePage = await archive(accessToken, staleClientQuery(scope));

      expect(textsOf(page)).toEqual(["No page", "Past progress", "Spoiler"]);
      expect(page.totalCount).toBe(3);
      expect(stalePage).toEqual(page);
    },
  );

  it.each(SOURCE_ELIGIBILITY.ineligible)(
    "lists no linked note of a %s book when no book is selected",
    async (status) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const bookId = await createBook(accessToken, {
        state: BOOK_STATES[status],
        title: FIXTURE.titles.reading,
      });
      const rhaenyra = await createCharacterInBook(accessToken, bookId, "Rhaenyra");
      const characterIds = [rhaenyra];
      await createNote(accessToken, bookId, { characterIds, text: "No page" });
      await createNote(accessToken, bookId, { characterIds, page: 101, text: "Past progress" });

      const page = await archive(accessToken, { contextCharacterId: rhaenyra });

      expect(page.items).toEqual([]);
      expect(page.totalCount).toBe(0);
    },
  );

  it("leaves out the notes of a later series part that is not started", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const first = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: FIXTURE.author }],
      bookType: "series_part",
      newSeries: { name: "A Song of Ice and Fire" },
      ownershipStatus: "owned",
      partNumber: 1,
      title: "A Game of Thrones",
      ...BOOK_STATES.reading,
    });
    expect(first.status).toBe(HttpStatus.CREATED);
    const second = await authed("post", "/api/books", accessToken).send({
      authors: [{ name: FIXTURE.author }],
      bookType: "series_part",
      ownershipStatus: "owned",
      partNumber: 2,
      seriesId: first.body.series.id,
      title: "A Clash of Kings",
      ...BOOK_STATES.not_started,
    });
    expect(second.status).toBe(HttpStatus.CREATED);
    const arya = await createCharacterInBook(accessToken, first.body.id, "Arya");
    await linkToBook(accessToken, second.body.id, arya);
    await createNote(accessToken, first.body.id, {
      characterIds: [arya],
      page: 10,
      text: "Part 1 opening",
    });
    await createNote(accessToken, second.body.id, {
      characterIds: [arya],
      page: 10,
      text: "Part 2 opening",
    });
    const scope = { contextCharacterId: arya };

    const page = await archive(accessToken, scope);
    const stalePage = await archive(accessToken, staleClientQuery(scope));

    expect(textsOf(page)).toEqual(["Part 1 opening"]);
    expect(page.totalCount).toBe(1);
    expect(stalePage).toEqual(page);
  });

  it("narrows the character's notes to the context book and still lists all of them", async () => {
    const hub = await seedHubArchive();
    const scope = { contextBookId: hub.books.reading, contextCharacterId: hub.rhaenyra };

    const page = await archive(hub.token, scope);
    const stalePage = await archive(hub.token, staleClientQuery(scope));
    const counts = await facets(hub.token, scope);

    expect(textsOf(page)).toEqual([
      HUB_TEXTS.readingWithinProgress,
      HUB_TEXTS.readingPastProgress,
      HUB_TEXTS.readingWithoutPage,
    ]);
    expect(page.totalCount).toBe(3);
    expect(counts.quickCounts.all).toBe(3);
    expect(stalePage).toEqual(page);
  });

  it("leaves out trashed notes and the notes of a trashed book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const keptBook = await createBook(accessToken, {
      state: BOOK_STATES.reading,
      title: FIXTURE.titles.reading,
    });
    const trashedBook = await createBook(accessToken, {
      state: BOOK_STATES.finished,
      title: FIXTURE.titles.finished,
    });
    const rhaenyra = await createCharacterInBook(accessToken, keptBook, "Rhaenyra");
    await linkToBook(accessToken, trashedBook, rhaenyra);
    const characterIds = [rhaenyra];
    await createNote(accessToken, keptBook, { characterIds, text: "Kept note" });
    const trashedNote = await createNote(accessToken, keptBook, {
      characterIds,
      text: "Trashed note",
    });
    await createNote(accessToken, trashedBook, { characterIds, text: "Note of a trashed book" });
    await moveToTrash(accessToken, `/api/notes/${trashedNote}`);
    await moveToTrash(accessToken, `/api/books/${trashedBook}`);
    const scope = { contextCharacterId: rhaenyra };

    const page = await archive(accessToken, scope);
    const counts = await facets(accessToken, scope);

    expect(textsOf(page)).toEqual(["Kept note"]);
    expect(page.totalCount).toBe(1);
    expect(counts.quickCounts.all).toBe(1);
  });
});

describe("GET /api/notes/books/facets character scope", () => {
  it("counts every linked note, to a stale client too", async () => {
    const hub = await seedHubArchive();
    const scope = { contextCharacterId: hub.rhaenyra };

    const result = await facets(hub.token, scope);
    const staleResult = await facets(hub.token, staleClientQuery(scope));

    expect(result.quickCounts).toEqual({
      all: 5,
      favorite: 3,
      no_spoiler: 4,
      pinned: 2,
      with_spoiler: 1,
    });
    expect(result.books).toEqual([
      { count: 3, id: hub.books.reading, title: FIXTURE.titles.reading },
      { count: 2, id: hub.books.finished, title: FIXTURE.titles.finished },
    ]);
    expect(result.categories).toEqual([
      { category: "plot", count: 3 },
      { category: "characters", count: 2 },
    ]);
    expect(staleResult).toEqual(result);
  });

  it("counts nothing for another reader's character", async () => {
    const hub = await seedHubArchive();
    const strangerHub = await seedHubArchive();

    const counts = await facets(hub.token, { contextCharacterId: strangerHub.rhaenyra });

    expect(counts.quickCounts.all).toBe(0);
    expect(counts.books).toEqual([]);
  });
});

describe("readerSafe param of a stale client", () => {
  it("is ignored by the list and the facets when no context character is given", async () => {
    const hub = await seedHubArchive();

    const page = await archive(hub.token, staleClientQuery({}));
    const counts = await facets(hub.token, staleClientQuery({}));

    expect(textsOf(page)).toEqual(Object.values(HUB_TEXTS).sort());
    expect(page.totalCount).toBe(6);
    expect(counts.quickCounts.all).toBe(6);
  });
});

describe("GET /api/notes/books character scope source books", () => {
  type EligibilityLibrary = {
    books: { finished: string; readingAtPage: string; readingWithoutPage: string; unread: string };
    character: string;
    token: string;
  };

  const ELIGIBILITY_TEXTS = {
    finished: "Book 1 note",
    readingAtPage: "Book 2 note",
    readingWithoutPage: "Book 4 note",
    unread: "Book 3 note",
  } as const;

  async function seedEligibilityLibrary(): Promise<EligibilityLibrary> {
    const { accessToken } = await context.registerVerifyAndLogin();
    const books = {
      finished: await createBook(accessToken, { state: BOOK_STATES.finished, title: "Book 1" }),
      readingAtPage: await createBook(accessToken, {
        state: { readingProgress: { currentPage: 70 }, readingStatus: "reading" },
        title: "Book 2",
      }),
      readingWithoutPage: await createBook(accessToken, {
        state: { readingStatus: "reading" },
        title: "Book 4",
      }),
      unread: await createBook(accessToken, { state: BOOK_STATES.not_started, title: "Book 3" }),
    };
    const character = await createCharacterInBook(accessToken, books.finished, "Rhaenyra");
    await linkToBook(accessToken, books.readingAtPage, character);
    await linkToBook(accessToken, books.unread, character);
    await linkToBook(accessToken, books.readingWithoutPage, character);
    const characterIds = [character];
    await createNote(accessToken, books.finished, {
      characterIds,
      text: ELIGIBILITY_TEXTS.finished,
    });
    await createNote(accessToken, books.readingAtPage, {
      characterIds,
      text: ELIGIBILITY_TEXTS.readingAtPage,
    });
    await createNote(accessToken, books.unread, { characterIds, text: ELIGIBILITY_TEXTS.unread });
    await createNote(accessToken, books.readingWithoutPage, {
      characterIds,
      text: ELIGIBILITY_TEXTS.readingWithoutPage,
    });
    return { books, character, token: accessToken };
  }

  it("keeps only finished books and books read to a known page when only the character is given", async () => {
    const library = await seedEligibilityLibrary();
    const scope = { contextCharacterId: library.character };

    const page = await archive(library.token, scope);
    const counts = await facets(library.token, scope);

    expect(textsOf(page)).toEqual([ELIGIBILITY_TEXTS.finished, ELIGIBILITY_TEXTS.readingAtPage]);
    expect(page.totalCount).toBe(2);
    expect(counts.quickCounts.all).toBe(2);
  });

  it("lists an unread book's notes once that book is the context book", async () => {
    const library = await seedEligibilityLibrary();

    const page = await archive(library.token, {
      contextBookId: library.books.unread,
      contextCharacterId: library.character,
    });

    expect(textsOf(page)).toEqual([ELIGIBILITY_TEXTS.unread]);
  });

  it("lists and counts no note of an unread book even when that book is selected", async () => {
    const library = await seedEligibilityLibrary();
    const scope = { book: library.books.unread, contextCharacterId: library.character };

    const page = await archive(library.token, scope);
    const counts = await facets(library.token, scope);

    expect(page.items).toEqual([]);
    expect(page.totalCount).toBe(0);
    expect(counts.quickCounts.all).toBe(0);
    expect(counts.books.map((book) => book.title).sort()).toEqual(["Book 1", "Book 2"]);
  });

  it("keeps only the source books of a selection that mixes a finished and an unread book", async () => {
    const library = await seedEligibilityLibrary();

    const page = await archive(library.token, {
      book: [library.books.finished, library.books.unread],
      contextCharacterId: library.character,
    });

    expect(textsOf(page)).toEqual([ELIGIBILITY_TEXTS.finished]);
    expect(page.totalCount).toBe(1);
  });
});
