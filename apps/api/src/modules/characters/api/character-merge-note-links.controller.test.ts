import type { NoteView } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { NoteViewSchema, PaginatedNotesSchema } from "@app/shared";
import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { NoteCharacterModel, NoteModel } from "../../../generated/prisma/models.js";
import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { StoragePort } from "../../media/domain/storage.port.js";
import { NOTE_PURGE_QUEUE_NAME } from "../../notes/domain/note-purge.js";
import { NotesModule } from "../../notes/notes.module.js";
import { CharactersModule } from "../characters.module.js";
import { CHARACTER_PURGE_QUEUE_NAME } from "../domain/character-purge.js";

type MergeScenario = {
  loser: string;
  loserOnlyAppearance: string;
  loserSharedAppearance: string;
  onlyLoserBook: string;
  sharedBook: string;
  survivor: string;
  survivorSharedAppearance: string;
  token: string;
};

type NoteSnapshot = Pick<NoteModel, "deletedAt" | "id" | "text" | "updatedAt">;

type OverlappingNotes = {
  linkedToBoth: string;
  linkedToLoser: string;
  linkedToSurvivor: string;
  trashedLinkedToLoser: string;
};

const FIXTURE = {
  linksBeforeMerge: 5,
  noteText: {
    linkedToBoth: "Both of them argued at the sietch gate",
    linkedToLoser: "Only the loser crossed the deep desert",
    linkedToSurvivor: "Only the survivor kept the night watch",
    repointed: "The loser left for Arrakis alone",
    trashedLinkedToLoser: "The loser hid a crysknife under the cloak",
  },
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
    [AuthModule, BooksModule, CharactersModule, NotesModule],
    [
      { provide: StoragePort, useValue: storageStub },
      { provide: getQueueToken(CHARACTER_PURGE_QUEUE_NAME), useValue: queueStub },
      { provide: getQueueToken(NOTE_PURGE_QUEUE_NAME), useValue: queueStub },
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

async function appearanceIdOf(bookId: string, characterId: string): Promise<string> {
  const row = await prisma.bookCharacter.findFirstOrThrow({
    select: { id: true },
    where: { bookId, characterId },
  });
  return row.id;
}

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function createBook(token: string, title: string): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    readingStatus: "finished",
    title,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createCharacter(token: string, name: string): Promise<string> {
  const res = await authed("post", "/api/characters", token).send({ character: { name } });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createNote(
  token: string,
  bookId: string,
  { characterIds, text }: { characterIds: string[]; text: string },
): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/notes`, token).send({
    characterIds,
    text,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return NoteViewSchema.parse(res.body).id;
}

function linkedCharacterIds(note: NoteView): string[] {
  return note.characters.map((character) => character.characterId);
}

async function linkToBook(token: string, bookId: string, characterId: string): Promise<void> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: { importance: "supporting" },
    characterId,
    mode: "existing",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
}

async function listNotesLinkedTo(token: string, characterId: string): Promise<NoteView[]> {
  const res = await authed("get", "/api/notes/books", token).query({
    contextCharacterId: characterId,
  });
  expect(res.status).toBe(HttpStatus.OK);
  return PaginatedNotesSchema.parse(res.body).items;
}

async function mergeLoserIntoSurvivor({ loser, survivor, token }: MergeScenario): Promise<void> {
  const res = await authed("post", `/api/characters/${survivor}/merge`, token).send({
    otherId: loser,
  });
  expect(res.status).toBe(HttpStatus.OK);
}

async function noteLinks(): Promise<NoteCharacterModel[]> {
  return prisma.noteCharacter.findMany({ select: { bookCharacterId: true, noteId: true } });
}

async function noteSnapshots(): Promise<NoteSnapshot[]> {
  return prisma.note.findMany({
    orderBy: { id: "asc" },
    select: { deletedAt: true, id: true, text: true, updatedAt: true },
  });
}

async function seedOverlappingNotes({
  loser,
  sharedBook,
  survivor,
  token,
}: MergeScenario): Promise<OverlappingNotes> {
  const notes = {
    linkedToBoth: await createNote(token, sharedBook, {
      characterIds: [survivor, loser],
      text: FIXTURE.noteText.linkedToBoth,
    }),
    linkedToLoser: await createNote(token, sharedBook, {
      characterIds: [loser],
      text: FIXTURE.noteText.linkedToLoser,
    }),
    linkedToSurvivor: await createNote(token, sharedBook, {
      characterIds: [survivor],
      text: FIXTURE.noteText.linkedToSurvivor,
    }),
    trashedLinkedToLoser: await createNote(token, sharedBook, {
      characterIds: [loser],
      text: FIXTURE.noteText.trashedLinkedToLoser,
    }),
  };
  await trashNote(token, notes.trashedLinkedToLoser);
  expect(await prisma.noteCharacter.count()).toBe(FIXTURE.linksBeforeMerge);
  return notes;
}

async function seedScenario(): Promise<MergeScenario> {
  const { accessToken } = await context.registerVerifyAndLogin();
  const sharedBook = await createBook(accessToken, "Dune");
  const onlyLoserBook = await createBook(accessToken, "Dune Messiah");
  const survivor = await createCharacter(accessToken, "Survivor");
  const loser = await createCharacter(accessToken, "Loser");
  await linkToBook(accessToken, sharedBook, survivor);
  await linkToBook(accessToken, sharedBook, loser);
  await linkToBook(accessToken, onlyLoserBook, loser);
  return {
    loser,
    loserOnlyAppearance: await appearanceIdOf(onlyLoserBook, loser),
    loserSharedAppearance: await appearanceIdOf(sharedBook, loser),
    onlyLoserBook,
    sharedBook,
    survivor,
    survivorSharedAppearance: await appearanceIdOf(sharedBook, survivor),
    token: accessToken,
  };
}

async function trashNote(token: string, noteId: string): Promise<void> {
  const res = await authed("delete", `/api/notes/${noteId}`, token);
  expect(res.status).toBe(HttpStatus.OK);
}

describe("POST /api/characters/:characterId/merge note links", () => {
  describe("in a book both characters appear in", () => {
    it("leaves every note, trashed ones included, with exactly one link on the survivor appearance", async () => {
      const scenario = await seedScenario();
      const notes = await seedOverlappingNotes(scenario);

      await mergeLoserIntoSurvivor(scenario);

      const links = await noteLinks();
      expect(links).toHaveLength(4);
      expect(links).toEqual(
        expect.arrayContaining([
          { bookCharacterId: scenario.survivorSharedAppearance, noteId: notes.linkedToBoth },
          { bookCharacterId: scenario.survivorSharedAppearance, noteId: notes.linkedToLoser },
          { bookCharacterId: scenario.survivorSharedAppearance, noteId: notes.linkedToSurvivor },
          {
            bookCharacterId: scenario.survivorSharedAppearance,
            noteId: notes.trashedLinkedToLoser,
          },
        ]),
      );
      expect(links.map((link) => link.bookCharacterId)).not.toContain(
        scenario.loserSharedAppearance,
      );
    });

    it("keeps every note row with its text, updatedAt and trash state, copying or removing none", async () => {
      const scenario = await seedScenario();
      await seedOverlappingNotes(scenario);
      const before = await noteSnapshots();
      expect(before).toHaveLength(4);

      await mergeLoserIntoSurvivor(scenario);

      expect(await noteSnapshots()).toEqual(before);
    });

    it("lists the loser's active notes under the survivor and leaves the trashed one out", async () => {
      const scenario = await seedScenario();
      const notes = await seedOverlappingNotes(scenario);

      await mergeLoserIntoSurvivor(scenario);

      const listed = await listNotesLinkedTo(scenario.token, scenario.survivor);
      const listedIds = listed.map((note) => note.id);
      expect(listedIds).toHaveLength(3);
      expect(listedIds).toEqual(
        expect.arrayContaining([notes.linkedToBoth, notes.linkedToLoser, notes.linkedToSurvivor]),
      );
    });

    it("shows the survivor as the only linked character of each listed note", async () => {
      const scenario = await seedScenario();
      await seedOverlappingNotes(scenario);

      await mergeLoserIntoSurvivor(scenario);

      const listed = await listNotesLinkedTo(scenario.token, scenario.survivor);
      expect(listed.map(linkedCharacterIds)).toEqual([
        [scenario.survivor],
        [scenario.survivor],
        [scenario.survivor],
      ]);
    });
  });

  describe("in a book only the loser appears in", () => {
    it("keeps the note link on the same appearance, now owned by the survivor", async () => {
      const scenario = await seedScenario();
      const noteId = await createNote(scenario.token, scenario.onlyLoserBook, {
        characterIds: [scenario.loser],
        text: FIXTURE.noteText.repointed,
      });

      await mergeLoserIntoSurvivor(scenario);

      expect(await noteLinks()).toEqual([
        { bookCharacterId: scenario.loserOnlyAppearance, noteId },
      ]);
      expect(await appearanceIdOf(scenario.onlyLoserBook, scenario.survivor)).toBe(
        scenario.loserOnlyAppearance,
      );
    });

    it("lists the note under the survivor with the survivor as its linked character", async () => {
      const scenario = await seedScenario();
      const noteId = await createNote(scenario.token, scenario.onlyLoserBook, {
        characterIds: [scenario.loser],
        text: FIXTURE.noteText.repointed,
      });

      await mergeLoserIntoSurvivor(scenario);

      const listed = await listNotesLinkedTo(scenario.token, scenario.survivor);
      expect(listed.map((note) => note.id)).toEqual([noteId]);
      expect(listed.map(linkedCharacterIds)).toEqual([[scenario.survivor]]);
    });
  });
});
