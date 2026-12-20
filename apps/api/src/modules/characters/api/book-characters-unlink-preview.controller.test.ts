import type { INestApplication } from "@nestjs/common";

import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../characters.module.js";

const RELATIONSHIPS = "/api/character-relationships";
const BOOK_CONTEXT_INVALID = "relationship_book_context_invalid";
const IMPACT_CHANGED = "character_impact_changed";
const MISSING_ID = "99999999-9999-4999-8999-999999999999";

type LinkedPair = {
  aliceBookCharacterId: string;
  aliceId: string;
  bobId: string;
  bookId: string;
};

type SeedTarget = LinkedPair & { userId: string };

type TargetSeeder = (target: SeedTarget) => Promise<void>;

type UnlinkRemovalCount = "aliasCount" | "factCount" | "roleCount" | "unlinkedNoteCount";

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

function authed(
  method: "delete" | "get" | "post" | "put",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function createBook(token: string, title: string): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Ursula K. Le Guin" }],
    ownershipStatus: "owned",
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

async function createFriendshipInBook(token: string, pair: LinkedPair): Promise<string> {
  const res = await postFriendship(token, {
    bookIds: [pair.bookId],
    sourceId: pair.aliceId,
    targetId: pair.bobId,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function createLinkedPair(token: string): Promise<LinkedPair> {
  const bookId = await createBook(token, "A Wizard of Earthsea");
  const aliceId = await createCharacter(token, "Alice");
  const bobId = await createCharacter(token, "Bob");
  const aliceBookCharacterId = await linkToBook(token, bookId, aliceId);
  await linkToBook(token, bookId, bobId);
  return { aliceBookCharacterId, aliceId, bobId, bookId };
}

function getUnlinkPreview(token: string, bookId: string, characterId: string): request.Test {
  return authed("get", `/api/books/${bookId}/characters/${characterId}/unlink-preview`, token);
}

async function linkToBook(token: string, bookId: string, characterId: string): Promise<string> {
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: {},
    characterId,
    mode: "existing",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  const link = await prisma.bookCharacter.findFirstOrThrow({ where: { bookId, characterId } });
  return link.id;
}

function postFriendship(
  token: string,
  { bookIds, sourceId, targetId }: { bookIds: string[]; sourceId: string; targetId: string },
): request.Test {
  return authed("post", RELATIONSHIPS, token).send({
    category: "social",
    directionality: "symmetric",
    initialBookStates: bookIds.map((bookId) => ({ bookId, status: "active" })),
    sourceCharacterId: sourceId,
    targetCharacterId: targetId,
    type: "friend_of",
  });
}

function requestUnlink(token: string, bookId: string, characterId: string): request.Test {
  return authed("delete", `/api/books/${bookId}/characters/${characterId}`, token);
}

async function seedBookContent({
  aliceBookCharacterId,
  aliceId,
  bookId,
  userId,
}: LinkedPair & { userId: string }): Promise<{ noteId: string }> {
  await prisma.characterAlias.createMany({
    data: [
      { bookId, characterId: aliceId, name: "Sparrowhawk", normalizedName: "sparrowhawk" },
      {
        bookId,
        characterId: aliceId,
        isSpoiler: true,
        name: "Archmage",
        normalizedName: "archmage",
      },
      { characterId: aliceId, name: "Ged", normalizedName: "ged" },
    ],
  });
  await prisma.bookCharacterRole.createMany({
    data: [
      { bookCharacterId: aliceBookCharacterId, roleType: "protagonist" },
      { bookCharacterId: aliceBookCharacterId, isSpoiler: true, roleType: "supporting" },
    ],
  });
  await prisma.characterFact.createMany({
    data: [
      { bookCharacterId: aliceBookCharacterId, text: "Names the shadow", title: "Shadow" },
      { bookCharacterId: aliceBookCharacterId, text: "Loses the hawk shape", title: "Hawk" },
    ],
  });
  const visibleNote = await prisma.note.create({
    data: {
      bookId,
      characterLinks: { create: { bookCharacterId: aliceBookCharacterId } },
      entityType: "book",
      text: "Alice crosses the Open Sea",
      userId,
    },
  });
  await prisma.note.create({
    data: {
      bookId,
      characterLinks: { create: { bookCharacterId: aliceBookCharacterId } },
      entityType: "book",
      isSpoiler: true,
      text: "Alice becomes Archmage",
      userId,
    },
  });
  return { noteId: visibleNote.id };
}

async function seedSpoilerAlias({ aliceId, bookId }: SeedTarget): Promise<void> {
  await prisma.characterAlias.create({
    data: {
      bookId,
      characterId: aliceId,
      isSpoiler: true,
      name: "Archmage",
      normalizedName: "archmage",
    },
  });
}

async function seedSpoilerNote({
  aliceBookCharacterId,
  bookId,
  userId,
}: SeedTarget): Promise<void> {
  await prisma.note.create({
    data: {
      bookId,
      characterLinks: { create: { bookCharacterId: aliceBookCharacterId } },
      entityType: "book",
      isSpoiler: true,
      text: "Alice becomes Archmage",
      userId,
    },
  });
}

async function seedSpoilerRole({ aliceBookCharacterId }: SeedTarget): Promise<void> {
  await prisma.bookCharacterRole.create({
    data: { bookCharacterId: aliceBookCharacterId, isSpoiler: true, roleType: "supporting" },
  });
}

async function seedVisibleAlias({ aliceId, bookId }: SeedTarget): Promise<void> {
  await prisma.characterAlias.create({
    data: { bookId, characterId: aliceId, name: "Sparrowhawk", normalizedName: "sparrowhawk" },
  });
}

async function seedVisibleFact({ aliceBookCharacterId }: SeedTarget): Promise<void> {
  await prisma.characterFact.create({
    data: { bookCharacterId: aliceBookCharacterId, text: "Names the shadow", title: "Shadow" },
  });
}

async function seedVisibleNote({
  aliceBookCharacterId,
  bookId,
  userId,
}: SeedTarget): Promise<void> {
  await prisma.note.create({
    data: {
      bookId,
      characterLinks: { create: { bookCharacterId: aliceBookCharacterId } },
      entityType: "book",
      text: "Alice crosses the Open Sea",
      userId,
    },
  });
}

async function seedVisibleRole({ aliceBookCharacterId }: SeedTarget): Promise<void> {
  await prisma.bookCharacterRole.create({
    data: { bookCharacterId: aliceBookCharacterId, roleType: "protagonist" },
  });
}

async function unlinkFromBook(token: string, bookId: string, characterId: string): Promise<void> {
  const preview = await getUnlinkPreview(token, bookId, characterId);
  expect(preview.status).toBe(HttpStatus.OK);
  const res = await requestUnlink(token, bookId, characterId).query({
    expectedImpact: preview.body.expectedImpact,
  });
  expect(res.status).toBe(HttpStatus.NO_CONTENT);
}

describe("GET /api/books/:bookId/characters/:characterId/unlink-preview", () => {
  it("returns reader-safe counts of what the unlink removes and the states it keeps", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    await seedBookContent({ ...pair, userId });
    await createFriendshipInBook(accessToken, pair);

    const res = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toEqual({
      aliasCount: 1,
      expectedImpact: expect.any(String),
      factCount: 2,
      hiddenScope: "included_uncounted",
      retainedRelationshipBookStateCount: 1,
      roleCount: 1,
      unlinkedNoteCount: 1,
    });
  });

  it("returns zero counts for a character with nothing attached in the book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);

    const res = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);

    expect(res.body).toEqual({
      aliasCount: 0,
      expectedImpact: expect.any(String),
      factCount: 0,
      hiddenScope: "included_uncounted",
      retainedRelationshipBookStateCount: 0,
      roleCount: 0,
      unlinkedNoteCount: 0,
    });
  });

  it("returns 404 for a book of another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const pair = await createLinkedPair(owner.accessToken);

    const res = await getUnlinkPreview(intruder.accessToken, pair.bookId, pair.aliceId);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("returns 404 for a character that is not linked to the book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    const stranger = await createCharacter(accessToken, "Tenar");

    const res = await getUnlinkPreview(accessToken, pair.bookId, stranger);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it("returns 404 for a missing book", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);

    const res = await getUnlinkPreview(accessToken, MISSING_ID, pair.aliceId);

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("DELETE /api/books/:bookId/characters/:characterId after the unlink preview", () => {
  it("keeps the relationship book state and still lets it be edited", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    const relationshipId = await createFriendshipInBook(accessToken, pair);
    await unlinkFromBook(accessToken, pair.bookId, pair.aliceId);

    const res = await authed(
      "put",
      `${RELATIONSHIPS}/${relationshipId}/books/${pair.bookId}`,
      accessToken,
    ).send({ description: "estranged", status: "ended" });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.bookStates).toEqual([
      expect.objectContaining({ bookId: pair.bookId, description: "estranged", status: "ended" }),
    ]);
  });

  it("rejects a new relationship state in the book for the unlinked character", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    const carolId = await createCharacter(accessToken, "Carol");
    await linkToBook(accessToken, pair.bookId, carolId);
    await unlinkFromBook(accessToken, pair.bookId, pair.aliceId);

    const res = await postFriendship(accessToken, {
      bookIds: [pair.bookId],
      sourceId: pair.aliceId,
      targetId: carolId,
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    expect(res.body.code).toBe(BOOK_CONTEXT_INVALID);
  });

  it("keeps the note but drops its link to the unlinked character", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    const { noteId } = await seedBookContent({ ...pair, userId });

    await unlinkFromBook(accessToken, pair.bookId, pair.aliceId);

    const note = await prisma.note.findUnique({ where: { id: noteId } });
    expect(note?.deletedAt).toBeNull();
    expect(await prisma.noteCharacter.count({ where: { noteId } })).toBe(0);
  });

  it("keeps the global character", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);

    await unlinkFromBook(accessToken, pair.bookId, pair.aliceId);

    const details = await authed("get", `/api/characters/${pair.aliceId}`, accessToken);
    expect(details.status).toBe(HttpStatus.OK);
    const stored = await prisma.character.findUniqueOrThrow({ where: { id: pair.aliceId } });
    expect(stored.deletedAt).toBeNull();
  });
});

describe("DELETE /api/books/:bookId/characters/:characterId with expectedImpact", () => {
  it.each<[UnlinkRemovalCount, TargetSeeder]>([
    ["aliasCount", seedVisibleAlias],
    ["factCount", seedVisibleFact],
    ["roleCount", seedVisibleRole],
    ["unlinkedNoteCount", seedVisibleNote],
  ])(
    "returns 409 character_impact_changed with the fresh preview when no expectedImpact is sent and %s is above zero",
    async (countKey, seedItem) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const pair = await createLinkedPair(accessToken);
      await seedItem({ ...pair, userId });

      const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId);
      const fresh = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);

      expect(res.status).toBe(HttpStatus.CONFLICT);
      expect(res.body.code).toBe(IMPACT_CHANGED);
      expect(res.body.details.preview).toEqual(fresh.body);
      expect(fresh.body).toMatchObject({ [countKey]: 1 });
    },
  );

  it("keeps the appearance and its facts when an unlink without expectedImpact is rejected", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    await seedVisibleFact({ ...pair, userId });

    await requestUnlink(accessToken, pair.bookId, pair.aliceId);

    const after = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);
    expect(after.status).toBe(HttpStatus.OK);
    expect(after.body.factCount).toBe(1);
  });

  it("returns 409 character_impact_changed with the fresh preview when a visible fact was added after the preview", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    const target = { ...pair, userId };
    await seedVisibleFact(target);
    const preview = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);
    await seedVisibleFact(target);

    const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId).query({
      expectedImpact: preview.body.expectedImpact,
    });
    const fresh = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe(IMPACT_CHANGED);
    expect(res.body.details.preview).toEqual(fresh.body);
    expect(fresh.body.factCount).toBe(2);
  });

  it("unlinks the character with 204 when expectedImpact matches the preview", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    await seedBookContent({ ...pair, userId });
    const preview = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);

    const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId).query({
      expectedImpact: preview.body.expectedImpact,
    });

    expect(res.status).toBe(HttpStatus.NO_CONTENT);
    const after = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);
    expect(after.status).toBe(HttpStatus.NOT_FOUND);
  });

  it.each<[string, TargetSeeder]>([
    ["a spoiler role", seedSpoilerRole],
    ["a spoiler book alias", seedSpoilerAlias],
  ])(
    "unlinks with the old expectedImpact when only %s was added after the preview",
    async (_label, seedHidden) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const pair = await createLinkedPair(accessToken);
      const target = { ...pair, userId };
      await seedVisibleFact(target);
      const preview = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);
      await seedHidden(target);

      const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId).query({
        expectedImpact: preview.body.expectedImpact,
      });

      expect(res.status).toBe(HttpStatus.NO_CONTENT);
    },
  );

  it("unlinks without expectedImpact when nothing is attached to the appearance", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);

    const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId);

    expect(res.status).toBe(HttpStatus.NO_CONTENT);
  });

  it("unlinks without expectedImpact when the preview counts only a relationship book state it keeps", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    await createFriendshipInBook(accessToken, pair);
    const preview = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);

    const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId);

    expect(preview.body.retainedRelationshipBookStateCount).toBe(1);
    expect(res.status).toBe(HttpStatus.NO_CONTENT);
  });

  it("unlinks without expectedImpact when only spoiler-marked items would be removed", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);
    const target = { ...pair, userId };
    await seedSpoilerRole(target);
    await seedSpoilerAlias(target);
    await seedSpoilerNote(target);

    const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId);

    expect(res.status).toBe(HttpStatus.NO_CONTENT);
  });

  it.each([
    ["an empty", ""],
    ["a 129 character", "a".repeat(129)],
  ])("returns 400 for %s expectedImpact and keeps the appearance", async (_label, value) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const pair = await createLinkedPair(accessToken);

    const res = await requestUnlink(accessToken, pair.bookId, pair.aliceId).query({
      expectedImpact: value,
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    const after = await getUnlinkPreview(accessToken, pair.bookId, pair.aliceId);
    expect(after.status).toBe(HttpStatus.OK);
  });
});
