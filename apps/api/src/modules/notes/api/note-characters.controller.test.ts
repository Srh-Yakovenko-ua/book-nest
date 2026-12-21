import type { ReadingStatus } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { NOTE_ERROR_CODES } from "@app/shared";
import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import { parseISO } from "date-fns";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../../characters/characters.module.js";
import { CHARACTER_PURGE_QUEUE_NAME } from "../../characters/domain/character-purge.js";
import { StoragePort } from "../../media/domain/storage.port.js";
import { SeriesModule } from "../../series/series.module.js";
import { NotesModule } from "../notes.module.js";

type ArchiveScenario = {
  books: { first: string; sequel: string };
  cast: { alicent: string; daemon: string; otto: string; rhaenyra: string };
  notes: {
    daemonAlone: string;
    noCharacters: string;
    rhaenyraAlicent: string;
    rhaenyraDaemon: string;
    rhaenyraDaemonSequel: string;
    rhaenyraOttoSpoiler: string;
  };
  token: string;
};

type BookReader = { accessToken: string; bookId: string };

type LinkedCharacter = { characterId: string };

type LinkedNoteSeed = {
  accessToken: string;
  alicent: string;
  bookId: string;
  daemon: string;
  noteId: string;
  rhaenyra: string;
};

type NoteSnapshot = { characterIds: string[]; text: string };

type StoredNote = { characters: LinkedCharacter[]; id: string; text: string };

type UnavailableCharacterCase = {
  label: string;
  seed: (reader: BookReader) => Promise<string>;
};

const FIXTURE = {
  charactersLimit: 20,
  missingCharacterId: "99999999-9999-4999-8999-999999999999",
  noteText: "A scene worth remembering",
  staleUpdatedAt: "2026-01-02T03:04:05.000Z",
} as const;

const ROUTES = {
  archive: "/api/notes/books",
  facets: "/api/notes/books/facets",
} as const;

const queueStub = {
  add: (): Promise<void> => Promise.resolve(),
  remove: (): Promise<void> => Promise.resolve(),
};

const storageStub = {
  delete: (): Promise<void> => Promise.resolve(),
  get: (): Promise<Buffer> => Promise.resolve(Buffer.alloc(0)),
  publicUrl: (key: string): string => `http://test.local/${key}`,
  put: (): Promise<void> => Promise.resolve(),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule, SeriesModule, CharactersModule, NotesModule],
    [
      { provide: StoragePort, useValue: storageStub },
      { provide: getQueueToken(CHARACTER_PURGE_QUEUE_NAME), useValue: queueStub },
    ],
  );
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

async function archiveNoteIds(token: string, query: string): Promise<string[]> {
  const res = await authed("get", `${ROUTES.archive}?${query}`, token);
  expect(res.status).toBe(HttpStatus.OK);
  return noteIdsOf(res.body.items);
}

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

function characterIdsOf(characters: LinkedCharacter[]): string[] {
  return characters.map((character) => character.characterId).sort();
}

async function createBook(
  token: string,
  title: string,
  readingStatus: ReadingStatus = "not_started",
): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Archmaester Gyldayn" }],
    ownershipStatus: "owned",
    readingStatus,
    title,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createCast(token: string, bookId: string, size: number): Promise<string[]> {
  const characterIds: string[] = [];
  for (let index = 1; index <= size; index += 1) {
    characterIds.push(await createCharacterInBook(token, bookId, `Kingsguard ${index}`));
  }
  return characterIds;
}

async function createCharacter(token: string, name: string): Promise<string> {
  const res = await authed("post", "/api/characters", token).send({ character: { name } });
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

function createNote(
  token: string,
  bookId: string,
  body: Record<string, unknown> = {},
): request.Test {
  return authed("post", `/api/books/${bookId}/notes`, token).send({
    text: FIXTURE.noteText,
    ...body,
  });
}

async function createNoteId(
  token: string,
  bookId: string,
  body: Record<string, unknown> = {},
): Promise<string> {
  const res = await createNote(token, bookId, body);
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createSeries(token: string): Promise<string> {
  const res = await authed("post", "/api/series", token).send({ name: "Targaryen Histories" });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

function createSeriesNote(
  token: string,
  seriesId: string,
  body: Record<string, unknown> = {},
): request.Test {
  return authed("post", `/api/series/${seriesId}/notes`, token).send({
    text: FIXTURE.noteText,
    ...body,
  });
}

async function linkToBook(token: string, bookId: string, characterId: string): Promise<void> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: { importance: "supporting" },
    characterId,
    mode: "existing",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
}

async function markStale(noteId: string): Promise<void> {
  await prisma.note.update({
    data: { updatedAt: parseISO(FIXTURE.staleUpdatedAt) },
    where: { id: noteId },
  });
}

function noteIdsOf(notes: Pick<StoredNote, "id">[]): string[] {
  return notes.map((note) => note.id).sort();
}

function patchNote(token: string, noteId: string, body: Record<string, unknown>): request.Test {
  return authed("patch", `/api/notes/${noteId}`, token).send(body);
}

async function readBookNote(token: string, bookId: string, noteId: string): Promise<NoteSnapshot> {
  const res = await authed("get", `/api/books/${bookId}/notes`, token);
  expect(res.status).toBe(HttpStatus.OK);
  const notes: StoredNote[] = res.body.notes;
  const note = notes.find((entry) => entry.id === noteId);
  expect(note).toBeDefined();
  return { characterIds: characterIdsOf(note?.characters ?? []), text: note?.text ?? "" };
}

async function restoreCharacter(token: string, characterId: string): Promise<void> {
  const res = await authed("post", `/api/characters/${characterId}/restore`, token);
  expect(res.status).toBe(HttpStatus.OK);
}

async function seedArchive(): Promise<ArchiveScenario> {
  const { accessToken } = await context.registerVerifyAndLogin();
  const first = await createBook(accessToken, "The Dance of the Dragons", "finished");
  const sequel = await createBook(accessToken, "The Dying of the Dragons", "finished");
  const rhaenyra = await createCharacterInBook(accessToken, first, "Rhaenyra");
  const daemon = await createCharacterInBook(accessToken, first, "Daemon");
  const alicent = await createCharacterInBook(accessToken, first, "Alicent");
  const otto = await createCharacterInBook(accessToken, first, "Otto");
  await linkToBook(accessToken, sequel, rhaenyra);
  await linkToBook(accessToken, sequel, daemon);

  const rhaenyraDaemon = await createNoteId(accessToken, first, {
    characterIds: [rhaenyra, daemon],
  });
  const rhaenyraAlicent = await createNoteId(accessToken, first, {
    characterIds: [rhaenyra, alicent],
  });
  const rhaenyraOttoSpoiler = await createNoteId(accessToken, first, {
    characterIds: [rhaenyra, otto],
    isSpoiler: true,
  });
  const daemonAlone = await createNoteId(accessToken, first, { characterIds: [daemon] });
  const noCharacters = await createNoteId(accessToken, first);
  const rhaenyraDaemonSequel = await createNoteId(accessToken, sequel, {
    characterIds: [rhaenyra, daemon],
  });

  return {
    books: { first, sequel },
    cast: { alicent, daemon, otto, rhaenyra },
    notes: {
      daemonAlone,
      noCharacters,
      rhaenyraAlicent,
      rhaenyraDaemon,
      rhaenyraDaemonSequel,
      rhaenyraOttoSpoiler,
    },
    token: accessToken,
  };
}

async function seedLinkedNote(): Promise<LinkedNoteSeed> {
  const { accessToken } = await context.registerVerifyAndLogin();
  const bookId = await createBook(accessToken, "The Dance of the Dragons");
  const rhaenyra = await createCharacterInBook(accessToken, bookId, "Rhaenyra");
  const daemon = await createCharacterInBook(accessToken, bookId, "Daemon");
  const alicent = await createCharacterInBook(accessToken, bookId, "Alicent");
  const noteId = await createNoteId(accessToken, bookId, { characterIds: [rhaenyra, daemon] });
  return { accessToken, alicent, bookId, daemon, noteId, rhaenyra };
}

function syntheticCharacterIds(count: number): string[] {
  const characterIds: string[] = [];
  for (let index = 1; index <= count; index += 1) {
    characterIds.push(`00000000-0000-4000-8000-${String(index).padStart(12, "0")}`);
  }
  return characterIds;
}

async function trashCharacter(token: string, characterId: string): Promise<void> {
  const preview = await authed("get", `/api/characters/${characterId}/deletion-preview`, token);
  expect(preview.status).toBe(HttpStatus.OK);
  const res = await authed(
    "delete",
    `/api/characters/${characterId}?confirm=true&expectedImpact=${encodeURIComponent(preview.body.expectedImpact)}`,
    token,
  );
  expect(res.status).toBe(HttpStatus.OK);
}

describe("POST /api/books/:bookId/notes with characters", () => {
  const UNAVAILABLE_CHARACTERS: UnavailableCharacterCase[] = [
    {
      label: "belongs to another reader",
      seed: async () => {
        const stranger = await context.registerVerifyAndLogin();
        const strangerBook = await createBook(stranger.accessToken, "A Stranger's Shelf");
        return createCharacterInBook(stranger.accessToken, strangerBook, "Mysaria");
      },
    },
    {
      label: "appears only in another book of the reader",
      seed: async ({ accessToken }) => {
        const otherBook = await createBook(accessToken, "The Sons of the Dragon");
        return createCharacterInBook(accessToken, otherBook, "Aegon");
      },
    },
    {
      label: "is not linked to any book",
      seed: ({ accessToken }) => createCharacter(accessToken, "Larys"),
    },
    {
      label: "is in the trash",
      seed: async ({ accessToken, bookId }) => {
        const trashed = await createCharacterInBook(accessToken, bookId, "Vaemond");
        await trashCharacter(accessToken, trashed);
        return trashed;
      },
    },
    {
      label: "does not exist",
      seed: () => Promise.resolve(FIXTURE.missingCharacterId),
    },
  ];

  it("links the given characters and returns them on the note", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, "The Dance of the Dragons");
    const rhaenyra = await createCharacterInBook(accessToken, bookId, "Rhaenyra");
    const daemon = await createCharacterInBook(accessToken, bookId, "Daemon");

    const res = await createNote(accessToken, bookId, { characterIds: [rhaenyra, daemon] });

    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.characters).toHaveLength(2);
    expect(res.body.characters).toEqual(
      expect.arrayContaining([
        {
          avatar: null,
          characterId: rhaenyra,
          displayName: null,
          name: "Rhaenyra",
          portrait: null,
        },
        {
          avatar: null,
          characterId: daemon,
          displayName: null,
          name: "Daemon",
          portrait: null,
        },
      ]),
    );
  });

  it("returns an empty character list when the note links none", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, "The Dance of the Dragons");
    await createCharacterInBook(accessToken, bookId, "Rhaenyra");

    const res = await createNote(accessToken, bookId);

    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.characters).toEqual([]);
  });

  it.each(UNAVAILABLE_CHARACTERS)(
    "rejects a character that $label and creates nothing",
    async ({ seed }) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const bookId = await createBook(accessToken, "The Dance of the Dragons");
      const rhaenyra = await createCharacterInBook(accessToken, bookId, "Rhaenyra");
      const unavailable = await seed({ accessToken, bookId });

      const res = await createNote(accessToken, bookId, { characterIds: [rhaenyra, unavailable] });

      expect(res.status).toBe(HttpStatus.BAD_REQUEST);
      expect(res.body.code).toBe(NOTE_ERROR_CODES.characterUnavailable);
      const stored = await authed("get", `/api/books/${bookId}/notes`, accessToken);
      expect(stored.body.totalCount).toBe(0);
    },
  );

  it("rejects more than 20 character ids", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, "The Dance of the Dragons");

    const res = await createNote(accessToken, bookId, {
      characterIds: syntheticCharacterIds(FIXTURE.charactersLimit + 1),
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "characterIds" })]),
    );
  });

  it("rejects a duplicated character id", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, "The Dance of the Dragons");
    const rhaenyra = await createCharacterInBook(accessToken, bookId, "Rhaenyra");

    const res = await createNote(accessToken, bookId, { characterIds: [rhaenyra, rhaenyra] });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.errorsMessages).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: "characterIds" })]),
    );
  });
});

describe("series notes and characters", () => {
  const SERIES_CHARACTER_PAYLOADS: { characterIds: string[]; label: string }[] = [
    { characterIds: [], label: "an empty character list" },
    { characterIds: [FIXTURE.missingCharacterId], label: "a character id" },
  ];

  it("returns an empty character list on a series note", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const seriesId = await createSeries(accessToken);

    const res = await createSeriesNote(accessToken, seriesId);

    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.characters).toEqual([]);
  });

  it.each(SERIES_CHARACTER_PAYLOADS)(
    "rejects a series note created with $label and stores nothing",
    async ({ characterIds }) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const seriesId = await createSeries(accessToken);

      const res = await createSeriesNote(accessToken, seriesId, { characterIds });

      expect(res.status).toBe(HttpStatus.BAD_REQUEST);
      expect(res.body.code).toBe(NOTE_ERROR_CODES.seriesCharactersUnsupported);
      const stored = await authed("get", `/api/series/${seriesId}/notes`, accessToken);
      expect(stored.body.totalCount).toBe(0);
    },
  );

  it.each(SERIES_CHARACTER_PAYLOADS)(
    "rejects a series note edited with $label",
    async ({ characterIds }) => {
      const { accessToken } = await context.registerVerifyAndLogin();
      const seriesId = await createSeries(accessToken);
      const created = await createSeriesNote(accessToken, seriesId);
      expect(created.status).toBe(HttpStatus.CREATED);

      const res = await patchNote(accessToken, created.body.id, { characterIds });

      expect(res.status).toBe(HttpStatus.BAD_REQUEST);
      expect(res.body.code).toBe(NOTE_ERROR_CODES.seriesCharactersUnsupported);
    },
  );
});

describe("PATCH /api/notes/:noteId with characters", () => {
  it("keeps the links when characterIds is omitted", async () => {
    const { accessToken, daemon, noteId, rhaenyra } = await seedLinkedNote();

    const res = await patchNote(accessToken, noteId, { text: "Rewritten after the reread" });

    expect(res.status).toBe(HttpStatus.OK);
    expect(characterIdsOf(res.body.characters)).toEqual([rhaenyra, daemon].sort());
  });

  it("clears the links on an empty list", async () => {
    const { accessToken, noteId } = await seedLinkedNote();

    const res = await patchNote(accessToken, noteId, { characterIds: [] });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.characters).toEqual([]);
  });

  it("replaces the links with the given list", async () => {
    const { accessToken, alicent, noteId } = await seedLinkedNote();

    const res = await patchNote(accessToken, noteId, { characterIds: [alicent] });

    expect(res.status).toBe(HttpStatus.OK);
    expect(characterIdsOf(res.body.characters)).toEqual([alicent]);
  });

  it.each([{ flag: "isFavorite" }, { flag: "isPinned" }])(
    "keeps the links and updatedAt when only $flag changes",
    async ({ flag }) => {
      const { accessToken, daemon, noteId, rhaenyra } = await seedLinkedNote();
      await markStale(noteId);

      const res = await patchNote(accessToken, noteId, { [flag]: true });

      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body[flag]).toBe(true);
      expect(res.body.updatedAt).toBe(FIXTURE.staleUpdatedAt);
      expect(characterIdsOf(res.body.characters)).toEqual([rhaenyra, daemon].sort());
    },
  );

  it("advances updatedAt when the linked set changes", async () => {
    const { accessToken, noteId, rhaenyra } = await seedLinkedNote();
    await markStale(noteId);

    const res = await patchNote(accessToken, noteId, { characterIds: [rhaenyra] });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.updatedAt).not.toBe(FIXTURE.staleUpdatedAt);
  });

  it("keeps updatedAt when the same set arrives in another order", async () => {
    const { accessToken, daemon, noteId, rhaenyra } = await seedLinkedNote();
    await markStale(noteId);

    const res = await patchNote(accessToken, noteId, { characterIds: [daemon, rhaenyra] });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.updatedAt).toBe(FIXTURE.staleUpdatedAt);
    expect(characterIdsOf(res.body.characters)).toEqual([rhaenyra, daemon].sort());
  });

  it("changes neither the text nor the links when one character is unavailable", async () => {
    const { accessToken, alicent, bookId, daemon, noteId, rhaenyra } = await seedLinkedNote();

    const res = await patchNote(accessToken, noteId, {
      characterIds: [alicent, FIXTURE.missingCharacterId],
      text: "Rewritten after the reread",
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.code).toBe(NOTE_ERROR_CODES.characterUnavailable);
    expect(await readBookNote(accessToken, bookId, noteId)).toEqual({
      characterIds: [rhaenyra, daemon].sort(),
      text: FIXTURE.noteText,
    });
  });
});

describe("links to a trashed character", () => {
  it("hides a trashed character from the note", async () => {
    const { accessToken, bookId, daemon, noteId, rhaenyra } = await seedLinkedNote();

    await trashCharacter(accessToken, daemon);

    const note = await readBookNote(accessToken, bookId, noteId);
    expect(note.characterIds).toEqual([rhaenyra]);
  });

  it("keeps the hidden link through an empty list so a restore brings it back", async () => {
    const { accessToken, bookId, daemon, noteId } = await seedLinkedNote();
    await trashCharacter(accessToken, daemon);

    const cleared = await patchNote(accessToken, noteId, { characterIds: [] });
    expect(cleared.status).toBe(HttpStatus.OK);
    expect(cleared.body.characters).toEqual([]);

    await restoreCharacter(accessToken, daemon);

    const note = await readBookNote(accessToken, bookId, noteId);
    expect(note.characterIds).toEqual([daemon]);
  });

  it("leaves a trashed character out of the character facet", async () => {
    const { accessToken, daemon, rhaenyra } = await seedLinkedNote();
    await trashCharacter(accessToken, daemon);

    const res = await authed("get", ROUTES.facets, accessToken);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.characters).toEqual([{ count: 1, id: rhaenyra, name: "Rhaenyra" }]);
  });

  it("counts a hidden link toward the 20 character limit", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken, "The Dance of the Dragons");
    const hidden = await createCharacterInBook(accessToken, bookId, "Criston");
    const visible = await createCast(accessToken, bookId, FIXTURE.charactersLimit);
    const noteId = await createNoteId(accessToken, bookId, { characterIds: [hidden] });
    await trashCharacter(accessToken, hidden);

    const overLimit = await patchNote(accessToken, noteId, { characterIds: visible });
    expect(overLimit.status).toBe(HttpStatus.BAD_REQUEST);
    expect(overLimit.body.code).toBe(NOTE_ERROR_CODES.charactersLimitExceeded);

    const withinLimit = await patchNote(accessToken, noteId, { characterIds: visible.slice(1) });
    expect(withinLimit.status).toBe(HttpStatus.OK);
    expect(withinLimit.body.characters).toHaveLength(FIXTURE.charactersLimit - 1);
  });
});

describe("GET /api/notes/books character filters", () => {
  it("returns only non-spoiler notes linking the character", async () => {
    const { cast, notes, token } = await seedArchive();

    const ids = await archiveNoteIds(token, `character=${cast.rhaenyra}`);

    expect(ids).toEqual(
      [notes.rhaenyraAlicent, notes.rhaenyraDaemon, notes.rhaenyraDaemonSequel].sort(),
    );
  });

  it("matches a note linking any of several characters", async () => {
    const { cast, notes, token } = await seedArchive();

    const ids = await archiveNoteIds(token, `character=${cast.alicent}&character=${cast.daemon}`);

    expect(ids).toEqual(
      [
        notes.daemonAlone,
        notes.rhaenyraAlicent,
        notes.rhaenyraDaemon,
        notes.rhaenyraDaemonSequel,
      ].sort(),
    );
  });

  it("includes spoiler notes in the context character scope", async () => {
    const { cast, notes, token } = await seedArchive();

    const ids = await archiveNoteIds(token, `contextCharacterId=${cast.rhaenyra}`);

    expect(ids).toEqual(
      [
        notes.rhaenyraAlicent,
        notes.rhaenyraDaemon,
        notes.rhaenyraDaemonSequel,
        notes.rhaenyraOttoSpoiler,
      ].sort(),
    );
  });

  it("combines the context character and the character filter with AND", async () => {
    const { cast, notes, token } = await seedArchive();

    const ids = await archiveNoteIds(
      token,
      `contextCharacterId=${cast.rhaenyra}&character=${cast.daemon}`,
    );

    expect(ids).toEqual([notes.rhaenyraDaemon, notes.rhaenyraDaemonSequel].sort());
  });

  it("keeps only the notes of the context book", async () => {
    const { books, cast, notes, token } = await seedArchive();

    const ids = await archiveNoteIds(
      token,
      `contextBookId=${books.first}&character=${cast.daemon}`,
    );

    expect(ids).toEqual([notes.daemonAlone, notes.rhaenyraDaemon].sort());
  });

  it.each(["character", "contextCharacterId"])(
    "returns an empty page for a character of another reader in %s",
    async (param) => {
      const { token } = await seedArchive();
      const stranger = await context.registerVerifyAndLogin();
      const strangerBook = await createBook(stranger.accessToken, "A Stranger's Shelf");
      const strangerCharacter = await createCharacterInBook(
        stranger.accessToken,
        strangerBook,
        "Mysaria",
      );

      const res = await authed("get", `${ROUTES.archive}?${param}=${strangerCharacter}`, token);

      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body.totalCount).toBe(0);
      expect(res.body.items).toEqual([]);
    },
  );
});

describe("GET /api/notes/books/facets characters", () => {
  it("leaves out the context character and counts distinct non-spoiler notes", async () => {
    const { cast, token } = await seedArchive();

    const res = await authed("get", `${ROUTES.facets}?contextCharacterId=${cast.rhaenyra}`, token);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.characters).toHaveLength(2);
    expect(res.body.characters).toEqual(
      expect.arrayContaining([
        { count: 1, id: cast.alicent, name: "Alicent" },
        { count: 2, id: cast.daemon, name: "Daemon" },
      ]),
    );
  });

  it("keeps the context scope when the character facet drops its own filter", async () => {
    const { cast, token } = await seedArchive();

    const res = await authed(
      "get",
      `${ROUTES.facets}?contextCharacterId=${cast.rhaenyra}&character=${cast.daemon}`,
      token,
    );

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.characters).toHaveLength(2);
    expect(res.body.characters).toEqual(
      expect.arrayContaining([
        { count: 1, id: cast.alicent, name: "Alicent" },
        { count: 2, id: cast.daemon, name: "Daemon" },
      ]),
    );
  });

  it("applies the character filter to the books facet", async () => {
    const { books, cast, token } = await seedArchive();

    const res = await authed(
      "get",
      `${ROUTES.facets}?contextCharacterId=${cast.rhaenyra}&character=${cast.daemon}`,
      token,
    );

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.books).toHaveLength(2);
    expect(res.body.books).toEqual(
      expect.arrayContaining([
        { count: 1, id: books.first, title: "The Dance of the Dragons" },
        { count: 1, id: books.sequel, title: "The Dying of the Dragons" },
      ]),
    );
  });
});
