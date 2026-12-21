import type { CharacterDeletionPreview } from "@app/shared";
import type { INestApplication } from "@nestjs/common";

import { CharacterDeletionPreviewSchema, CharacterImpactChangedDetailsSchema } from "@app/shared";
import { getQueueToken } from "@nestjs/bullmq";
import { HttpStatus } from "@nestjs/common";
import { subDays } from "date-fns";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { TRASH_RETENTION } from "../../../core/trash-retention.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { StoragePort } from "../../media/domain/storage.port.js";
import { CharacterLifecycleService } from "../application/character-lifecycle.service.js";
import { CharactersModule } from "../characters.module.js";
import { CHARACTER_PURGE_QUEUE_NAME } from "../domain/character-purge.js";

const MISSING_ID = "99999999-9999-4999-8999-999999999999";

const addCalls: { data: unknown; name: string; opts: unknown }[] = [];
const removeCalls: string[] = [];

const queueStub = {
  add: (name: string, data: unknown, opts: unknown): Promise<void> => {
    addCalls.push({ data, name, opts });
    return Promise.resolve();
  },
  remove: (jobId: string): Promise<void> => {
    removeCalls.push(jobId);
    return Promise.resolve();
  },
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
let service: CharacterLifecycleService;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule, CharactersModule],
    [
      { provide: StoragePort, useValue: storageStub },
      { provide: getQueueToken(CHARACTER_PURGE_QUEUE_NAME), useValue: queueStub },
    ],
  );
  app = context.app;
  prisma = app.get(PrismaService);
  service = app.get(CharacterLifecycleService);
});

beforeEach(() => {
  context.reset();
  addCalls.length = 0;
  removeCalls.length = 0;
});

afterEach(async () => {
  await truncateAllTables(app);
});

afterAll(async () => {
  await context.close();
});

function authed(
  method: "delete" | "get" | "patch" | "post",
  path: string,
  token: string,
): request.Test {
  return request(app.getHttpServer())[method](path).set("Authorization", `Bearer ${token}`);
}

async function createBook(token: string, overrides: Record<string, unknown> = {}): Promise<string> {
  const res = await authed("post", "/api/books", token).send({
    authors: [{ name: "Frank Herbert" }],
    ownershipStatus: "owned",
    readingStatus: "finished",
    title: "Dune",
    ...overrides,
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

const bookProfile = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  importance: "central",
  ...overrides,
});

async function createNewInBook(
  token: string,
  bookId: string,
  character: Record<string, unknown>,
  profile: Record<string, unknown> = {},
): Promise<request.Response> {
  return authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: bookProfile(profile),
    character: { name: "Paul Atreides", ...character },
    mode: "new",
  });
}

async function createTag(token: string, name: string): Promise<string> {
  const res = await authed("post", "/api/tags", token).send({ name });
  expect(res.status).toBe(HttpStatus.CREATED);
  return res.body.id;
}

async function insertMedia(userId: string, kind = "avatar"): Promise<string> {
  const asset = await prisma.mediaAsset.create({
    data: {
      contentType: "image/webp",
      height: 100,
      kind,
      sizeBytes: 1234,
      storageKey: `media/${kind}/${randomUUID()}/image.webp`,
      userId,
      width: 100,
    },
  });
  return asset.id;
}

describe("DELETE /api/characters/:characterId (soft delete)", () => {
  it("requires an explicit confirm=true flag", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await authed("post", "/api/characters", accessToken).send({
      character: { name: "Paul Atreides" },
    });
    const characterId = created.body.id;

    const missing = await authed("delete", `/api/characters/${characterId}`, accessToken);
    expect(missing.status).toBe(HttpStatus.BAD_REQUEST);

    const falsy = await authed(
      "delete",
      `/api/characters/${characterId}?confirm=false`,
      accessToken,
    );
    expect(falsy.status).toBe(HttpStatus.BAD_REQUEST);

    const confirmed = await authed(
      "delete",
      `/api/characters/${characterId}?confirm=true`,
      accessToken,
    );
    expect(confirmed.status).toBe(HttpStatus.OK);
  });

  it("hides the character from every read context and enqueues a delayed purge job", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const created = await createNewInBook(accessToken, bookId, { name: "Paul Atreides" });
    const characterId = created.body.id;

    const deleted = await deleteWithConsent(accessToken, characterId);
    expect(deleted.status).toBe(HttpStatus.OK);
    expect(deleted.body).toMatchObject({ characterId });
    expect(typeof deleted.body.deletedAt).toBe("string");
    expect(typeof deleted.body.purgeAt).toBe("string");

    const stored = await prisma.character.findUnique({ where: { id: characterId } });
    expect(stored?.deletedAt).not.toBeNull();

    const globalDetails = await authed("get", `/api/characters/${characterId}`, accessToken);
    expect(globalDetails.status).toBe(HttpStatus.NOT_FOUND);

    const combined = await authed(
      "get",
      `/api/books/${bookId}/characters/${characterId}`,
      accessToken,
    );
    expect(combined.status).toBe(HttpStatus.NOT_FOUND);

    const roster = await authed("get", `/api/books/${bookId}/characters`, accessToken);
    expect(roster.status).toBe(HttpStatus.OK);
    expect(roster.body.totalCount).toBe(0);
    expect(roster.body.items).toHaveLength(0);

    expect(addCalls).toHaveLength(1);
    expect(addCalls[0]).toMatchObject({
      data: { characterId, userId },
      name: "character-purge",
      opts: { delay: TRASH_RETENTION.purgeDelayMs, jobId: characterId },
    });
  });

  it("returns 404 when deleting an already soft-deleted character", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await authed("post", "/api/characters", accessToken).send({
      character: { name: "Paul Atreides" },
    });
    const characterId = created.body.id;

    await authed("delete", `/api/characters/${characterId}?confirm=true`, accessToken).expect(
      HttpStatus.OK,
    );

    const again = await authed(
      "delete",
      `/api/characters/${characterId}?confirm=true`,
      accessToken,
    );
    expect(again.status).toBe(HttpStatus.NOT_FOUND);
    expect(again.body.code).toBe("character_not_found");
  });

  it("returns 404 for a foreign character without leaking existence", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const created = await authed("post", "/api/characters", owner.accessToken).send({
      character: { name: "Paul Atreides" },
    });
    const characterId = created.body.id;

    const foreign = await authed(
      "delete",
      `/api/characters/${characterId}?confirm=true`,
      intruder.accessToken,
    );
    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);
    expect(addCalls).toHaveLength(0);
  });
});

describe("POST /api/characters/:characterId/restore", () => {
  it("clears the soft-delete, restores full state and cancels the queued purge job", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const created = await createNewInBook(
      accessToken,
      bookId,
      { aliases: [{ name: "Usul", type: "nickname" }], name: "Paul Atreides" },
      { roles: [{ roleType: "protagonist" }, { roleType: "supporting" }] },
    );
    const characterId = created.body.id;
    const tagId = await createTag(accessToken, "Hero");
    await authed("patch", `/api/books/${bookId}/characters/${characterId}`, accessToken).send({
      tagIds: [tagId],
    });

    const deleted = await deleteWithConsent(accessToken, characterId);
    expect(deleted.status).toBe(HttpStatus.OK);
    removeCalls.length = 0;

    const restored = await authed("post", `/api/characters/${characterId}/restore`, accessToken);
    expect(restored.status).toBe(HttpStatus.OK);
    expect(restored.body.id).toBe(characterId);
    expect(restored.body.appearances).toHaveLength(1);
    expect(restored.body.appearances[0].roles).toHaveLength(2);
    const globalAliases = restored.body.aliases.filter(
      (alias: { bookId: null | string }) => alias.bookId === null,
    );
    expect(globalAliases).toHaveLength(1);
    expect(globalAliases[0].name).toBe("Usul");

    expect(removeCalls).toEqual([characterId]);
    expect(await prisma.characterTag.count({ where: { characterId } })).toBe(1);

    const readBack = await authed("get", `/api/characters/${characterId}`, accessToken);
    expect(readBack.status).toBe(HttpStatus.OK);
  });

  it("returns 404 for a character that is not soft-deleted, foreign or missing", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const created = await authed("post", "/api/characters", owner.accessToken).send({
      character: { name: "Paul Atreides" },
    });
    const characterId = created.body.id;

    const notDeleted = await authed(
      "post",
      `/api/characters/${characterId}/restore`,
      owner.accessToken,
    );
    expect(notDeleted.status).toBe(HttpStatus.NOT_FOUND);

    await authed("delete", `/api/characters/${characterId}?confirm=true`, owner.accessToken).expect(
      HttpStatus.OK,
    );
    const foreign = await authed(
      "post",
      `/api/characters/${characterId}/restore`,
      intruder.accessToken,
    );
    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);

    const missing = await authed(
      "post",
      `/api/characters/${MISSING_ID}/restore`,
      owner.accessToken,
    );
    expect(missing.status).toBe(HttpStatus.NOT_FOUND);
  });
});

describe("GET /api/characters/:characterId/deletion-preview", () => {
  it("returns impact counts without any character field values", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const created = await createNewInBook(
      accessToken,
      bookId,
      { aliases: [{ name: "Usul", type: "nickname" }], name: "Paul Atreides" },
      { roles: [{ roleType: "protagonist" }, { roleType: "supporting" }] },
    );
    const characterId = created.body.id;
    const tagId = await createTag(accessToken, "Hero");
    await authed("patch", `/api/books/${bookId}/characters/${characterId}`, accessToken).send({
      tagIds: [tagId],
    });

    const preview = await authed(
      "get",
      `/api/characters/${characterId}/deletion-preview`,
      accessToken,
    );
    expect(preview.status).toBe(HttpStatus.OK);
    expect(preview.body).toEqual({
      aliasCount: 1,
      appearanceCount: 1,
      expectedImpact: expect.any(String),
      factCount: 0,
      formCount: 0,
      groupCount: 0,
      hiddenScope: "included_uncounted",
      relationshipBookStateCount: 0,
      relationshipCount: 0,
      roleCount: 2,
      tagCount: 1,
      theoryCount: 0,
      unlinkedNoteCount: 0,
    });
    expect(Object.keys(preview.body).sort()).toEqual([
      "aliasCount",
      "appearanceCount",
      "expectedImpact",
      "factCount",
      "formCount",
      "groupCount",
      "hiddenScope",
      "relationshipBookStateCount",
      "relationshipCount",
      "roleCount",
      "tagCount",
      "theoryCount",
      "unlinkedNoteCount",
    ]);
    expect(JSON.stringify(preview.body)).not.toContain("Paul Atreides");
    expect(JSON.stringify(preview.body)).not.toContain("Usul");
  });

  it("counts the dependent resources that a full delete cascades away", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const paul = await createNewInBook(accessToken, bookId, { name: "Paul Atreides" });
    const chani = await createNewInBook(accessToken, bookId, { name: "Chani" });
    const characterId = paul.body.id;

    const form = await authed("post", `/api/characters/${characterId}/forms`, accessToken).send({
      formType: "alter_ego",
      name: "Muad Dib",
    });
    expect(form.status).toBe(HttpStatus.CREATED);

    const relationship = await authed("post", "/api/character-relationships", accessToken).send({
      category: "social",
      directionality: "symmetric",
      sourceCharacterId: characterId,
      targetCharacterId: chani.body.id,
      type: "ally_of",
    });
    expect(relationship.status).toBe(HttpStatus.CREATED);

    const preview = await authed(
      "get",
      `/api/characters/${characterId}/deletion-preview`,
      accessToken,
    );
    expect(preview.status).toBe(HttpStatus.OK);
    expect(preview.body).toMatchObject({ formCount: 1, relationshipCount: 1 });
  });

  it("returns 404 for a foreign or missing character", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const created = await authed("post", "/api/characters", owner.accessToken).send({
      character: { name: "Paul Atreides" },
    });
    const characterId = created.body.id;

    const foreign = await authed(
      "get",
      `/api/characters/${characterId}/deletion-preview`,
      intruder.accessToken,
    );
    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);

    const missing = await authed(
      "get",
      `/api/characters/${MISSING_ID}/deletion-preview`,
      owner.accessToken,
    );
    expect(missing.status).toBe(HttpStatus.NOT_FOUND);
  });
});

async function backdatePurgeWindow(characterId: string): Promise<void> {
  await prisma.character.update({
    data: TRASH_RETENTION.stamp(subDays(new Date(), TRASH_RETENTION.days + 1)),
    where: { id: characterId },
  });
}

describe("character purge", () => {
  it("physically deletes a soft-deleted character and cascades its book links", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const created = await createNewInBook(
      accessToken,
      bookId,
      { name: "Paul Atreides" },
      { roles: [{ roleType: "protagonist" }] },
    );
    const characterId = created.body.id;
    const deleted = await deleteWithConsent(accessToken, characterId);
    expect(deleted.status).toBe(HttpStatus.OK);
    await backdatePurgeWindow(characterId);

    await service.purge({ characterId, userId });

    expect(await prisma.character.count({ where: { id: characterId } })).toBe(0);
    expect(await prisma.bookCharacter.count({ where: { characterId } })).toBe(0);
    expect(
      await prisma.bookCharacterRole.count({ where: { bookCharacter: { characterId } } }),
    ).toBe(0);
  });

  it("is a no-op when the character was restored before the purge runs", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const created = await authed("post", "/api/characters", accessToken).send({
      character: { name: "Paul Atreides" },
    });
    const characterId = created.body.id;
    await authed("delete", `/api/characters/${characterId}?confirm=true`, accessToken).expect(
      HttpStatus.OK,
    );
    await authed("post", `/api/characters/${characterId}/restore`, accessToken).expect(
      HttpStatus.OK,
    );

    await service.purge({ characterId, userId });

    expect(await prisma.character.count({ where: { id: characterId } })).toBe(1);
  });

  it("keeps a soft-deleted character whose grace window has not elapsed", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const created = await authed("post", "/api/characters", accessToken).send({
      character: { name: "Paul Atreides" },
    });
    const characterId = created.body.id;
    await authed("delete", `/api/characters/${characterId}?confirm=true`, accessToken).expect(
      HttpStatus.OK,
    );

    await service.purge({ characterId, userId });

    expect(await prisma.character.count({ where: { id: characterId } })).toBe(1);
  });

  it("deletes orphaned media but keeps media still referenced elsewhere", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const bookId = await createBook(accessToken);
    const orphanMediaId = await insertMedia(userId, "avatar");
    const sharedMediaId = await insertMedia(userId, "avatar");

    const created = await authed("post", "/api/characters", accessToken).send({
      character: { avatarMediaId: orphanMediaId, name: "Paul Atreides" },
      firstAppearance: { bookId, bookProfile: bookProfile({ portraitMediaId: sharedMediaId }) },
    });
    expect(created.status).toBe(HttpStatus.CREATED);
    const characterId = created.body.id;

    const keeper = await authed("post", "/api/characters", accessToken).send({
      character: { avatarMediaId: sharedMediaId, name: "Chani" },
    });
    expect(keeper.status).toBe(HttpStatus.CREATED);

    const deleted = await deleteWithConsent(accessToken, characterId);
    expect(deleted.status).toBe(HttpStatus.OK);
    await backdatePurgeWindow(characterId);

    await service.purge({ characterId, userId });

    expect(await prisma.character.count({ where: { id: characterId } })).toBe(0);
    expect(await prisma.mediaAsset.count({ where: { id: orphanMediaId } })).toBe(0);
    expect(await prisma.mediaAsset.count({ where: { id: sharedMediaId } })).toBe(1);
  });
});

async function createAndTrashCharacter(
  token: string,
  name: string,
): Promise<{ characterId: string; deletedAt: string }> {
  const bookId = await createBook(token);
  const created = await createNewInBook(token, bookId, { name });
  expect(created.status).toBe(HttpStatus.CREATED);
  const deletedAt = await trashCharacter(token, created.body.id);
  return { characterId: created.body.id, deletedAt };
}

function restoreCharacter(token: string, characterId: string): request.Test {
  return authed("post", `/api/characters/${characterId}/restore`, token);
}

async function trashCharacter(token: string, characterId: string): Promise<string> {
  const res = await deleteWithConsent(token, characterId);
  expect(res.status).toBe(HttpStatus.OK);
  return res.body.deletedAt;
}

describe("POST /api/characters/:characterId/restore with expectedDeletedAt", () => {
  it("restores the character deleted at exactly that time", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId, deletedAt } = await createAndTrashCharacter(accessToken, "Stamped");

    const res = await restoreCharacter(accessToken, characterId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.id).toBe(characterId);
  });

  it("answers a missing and a foreign character with the same 404 unavailable", async () => {
    const owner = await context.registerVerifyAndLogin();
    const { characterId, deletedAt } = await createAndTrashCharacter(owner.accessToken, "Private");
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });

    const foreign = await restoreCharacter(stranger.accessToken, characterId).query({
      expectedDeletedAt: deletedAt,
    });
    const missing = await restoreCharacter(stranger.accessToken, MISSING_ID).query({
      expectedDeletedAt: deletedAt,
    });

    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);
    expect(foreign.body.code).toBe("trash_restore_unavailable");
    expect(missing.status).toBe(HttpStatus.NOT_FOUND);
    expect({ code: missing.body.code, message: missing.body.message }).toEqual({
      code: foreign.body.code,
      message: foreign.body.message,
    });
  });

  it("returns 404 unavailable once the character has been purged", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { characterId, deletedAt } = await createAndTrashCharacter(accessToken, "Gone");
    await backdatePurgeWindow(characterId);
    await service.purge({ characterId, userId });

    const res = await restoreCharacter(accessToken, characterId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.body.code).toBe("trash_restore_unavailable");
  });

  it("returns 409 already active when the character was restored in the meantime", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId, deletedAt } = await createAndTrashCharacter(accessToken, "Twice");
    await restoreCharacter(accessToken, characterId).expect(HttpStatus.OK);

    const res = await restoreCharacter(accessToken, characterId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("trash_restore_already_active");
  });

  it("returns 409 stale and keeps the character trashed when it was deleted again later", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId, deletedAt } = await createAndTrashCharacter(accessToken, "Again");
    await restoreCharacter(accessToken, characterId).expect(HttpStatus.OK);
    const secondDeletedAt = await trashCharacter(accessToken, characterId);
    expect(secondDeletedAt).not.toBe(deletedAt);

    const res = await restoreCharacter(accessToken, characterId).query({
      expectedDeletedAt: deletedAt,
    });

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("trash_restore_stale");
    const stored = await prisma.character.findUniqueOrThrow({
      select: { deletedAt: true },
      where: { id: characterId },
    });
    expect(stored.deletedAt).toEqual(new Date(secondDeletedAt));
  });

  it("rejects a malformed stamp with 400", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId } = await createAndTrashCharacter(accessToken, "Malformed");

    const res = await restoreCharacter(accessToken, characterId).query({
      expectedDeletedAt: "soon",
    });

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });
});

type CharacterInBook = { bookCharacterId: string; bookId: string; characterId: string };

async function createCharacterInBook(token: string): Promise<CharacterInBook> {
  const bookId = await createBook(token);
  const created = await createNewInBook(token, bookId, { name: "Paul Atreides" });
  expect(created.status).toBe(HttpStatus.CREATED);
  const characterId: string = created.body.id;
  const link = await prisma.bookCharacter.findFirstOrThrow({ where: { bookId, characterId } });
  return { bookCharacterId: link.id, bookId, characterId };
}

async function deleteWithConsent(token: string, characterId: string): Promise<request.Response> {
  const preview = await getDeletionPreview(token, characterId);
  expect(preview.status).toBe(HttpStatus.OK);
  return deleteWithImpact(token, characterId, preview.body.expectedImpact);
}

function deleteWithImpact(
  token: string,
  characterId: string,
  expectedImpact: string,
): request.Test {
  return authed("delete", `/api/characters/${characterId}`, token).query({
    confirm: "true",
    expectedImpact,
  });
}

function getDeletionPreview(token: string, characterId: string): request.Test {
  return authed("get", `/api/characters/${characterId}/deletion-preview`, token);
}

async function seedSpoilerAlias(characterId: string): Promise<void> {
  await prisma.characterAlias.create({
    data: {
      characterId,
      isSpoiler: true,
      name: "Kwisatz Haderach",
      normalizedName: "kwisatz haderach",
    },
  });
}

async function seedVisibleFact(bookCharacterId: string, title = "Sandrider"): Promise<void> {
  await prisma.characterFact.create({
    data: { bookCharacterId, text: "Rides the sandworm", title },
  });
}

const NOTE_TRASHED_AT = new Date("2026-03-01T10:00:00.000Z");

async function seedLinkedNote({
  bookCharacterId,
  bookId,
  kind,
  userId,
}: {
  bookCharacterId: string;
  bookId: string;
  kind: "spoiler" | "trashed" | "visible";
  userId: string;
}): Promise<void> {
  const trashStamp =
    kind === "trashed" ? { deletedAt: NOTE_TRASHED_AT, purgeAt: NOTE_TRASHED_AT } : {};
  await prisma.note.create({
    data: {
      bookId,
      characterLinks: { create: { bookCharacterId } },
      entityType: "book",
      isSpoiler: kind === "spoiler",
      text: "Paul drinks the Water of Life",
      userId,
      ...trashStamp,
    },
  });
}

describe("GET /api/characters/:characterId/deletion-preview reader safety", () => {
  it("counts only unmarked aliases and roles while counting every fact", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookCharacterId, characterId } = await createCharacterInBook(accessToken);
    await prisma.characterAlias.create({
      data: { characterId, name: "Usul", normalizedName: "usul" },
    });
    await seedSpoilerAlias(characterId);
    await prisma.bookCharacterRole.create({ data: { bookCharacterId, roleType: "protagonist" } });
    await prisma.bookCharacterRole.create({
      data: { bookCharacterId, isSpoiler: true, roleType: "supporting" },
    });
    await seedVisibleFact(bookCharacterId);
    await seedVisibleFact(bookCharacterId, "Fremen");

    const preview = await getDeletionPreview(accessToken, characterId);

    expect(preview.body).toMatchObject({ aliasCount: 1, factCount: 2, roleCount: 1 });
  });

  it("counts only active non-spoiler notes linked to the character", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { bookCharacterId, bookId, characterId } = await createCharacterInBook(accessToken);
    await seedLinkedNote({ bookCharacterId, bookId, kind: "visible", userId });
    await seedLinkedNote({ bookCharacterId, bookId, kind: "spoiler", userId });
    await seedLinkedNote({ bookCharacterId, bookId, kind: "trashed", userId });

    const preview = await getDeletionPreview(accessToken, characterId);

    expect(preview.body.unlinkedNoteCount).toBe(1);
  });

  it("keeps the fingerprint when only a spoiler alias is added", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId } = await createCharacterInBook(accessToken);
    const before = await getDeletionPreview(accessToken, characterId);
    await seedSpoilerAlias(characterId);

    const after = await getDeletionPreview(accessToken, characterId);

    expect(after.body.expectedImpact).toBe(before.body.expectedImpact);
  });
});

describe("DELETE /api/characters/:characterId with expectedImpact", () => {
  it("trashes the character when the impact matches the preview", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId } = await createCharacterInBook(accessToken);
    const preview = await getDeletionPreview(accessToken, characterId);

    const res = await deleteWithImpact(accessToken, characterId, preview.body.expectedImpact);

    expect(res.status).toBe(HttpStatus.OK);
    const stored = await prisma.character.findUniqueOrThrow({ where: { id: characterId } });
    expect(stored.deletedAt).not.toBeNull();
  });

  it("returns 409 character_impact_changed with the fresh preview after a visible fact was added", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookCharacterId, characterId } = await createCharacterInBook(accessToken);
    const preview = await getDeletionPreview(accessToken, characterId);
    await seedVisibleFact(bookCharacterId);

    const res = await deleteWithImpact(accessToken, characterId, preview.body.expectedImpact);
    const fresh = await getDeletionPreview(accessToken, characterId);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("character_impact_changed");
    expect(res.body.details.preview).toEqual(fresh.body);
    expect(fresh.body.factCount).toBe(1);
  });

  it("keeps the character active when the delete is rejected as changed", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { bookCharacterId, characterId } = await createCharacterInBook(accessToken);
    const preview = await getDeletionPreview(accessToken, characterId);
    await seedVisibleFact(bookCharacterId);

    await deleteWithImpact(accessToken, characterId, preview.body.expectedImpact);

    const details = await authed("get", `/api/characters/${characterId}`, accessToken);
    expect(details.status).toBe(HttpStatus.OK);
  });

  it("trashes the character when only a spoiler alias changed after the preview", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId } = await createCharacterInBook(accessToken);
    const preview = await getDeletionPreview(accessToken, characterId);
    await seedSpoilerAlias(characterId);

    const res = await deleteWithImpact(accessToken, characterId, preview.body.expectedImpact);

    expect(res.status).toBe(HttpStatus.OK);
  });

  it("returns 409 character_impact_changed with the preview when a character with an appearance is deleted without a fingerprint", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId } = await createCharacterInBook(accessToken);

    const res = await authed("delete", `/api/characters/${characterId}?confirm=true`, accessToken);
    const preview = await getDeletionPreview(accessToken, characterId);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("character_impact_changed");
    expect(res.body.details.preview).toEqual(preview.body);
    expect(preview.body.appearanceCount).toBe(1);
  });

  it("keeps the character active when it is deleted without a fingerprint while it has an appearance", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId } = await createCharacterInBook(accessToken);

    await authed("delete", `/api/characters/${characterId}?confirm=true`, accessToken);

    const details = await authed("get", `/api/characters/${characterId}`, accessToken);
    expect(details.status).toBe(HttpStatus.OK);
  });

  it("trashes a bare character without a fingerprint", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const created = await authed("post", "/api/characters", accessToken).send({
      character: { name: "Paul Atreides" },
    });
    expect(created.status).toBe(HttpStatus.CREATED);

    const res = await authed(
      "delete",
      `/api/characters/${created.body.id}?confirm=true`,
      accessToken,
    );

    expect(res.status).toBe(HttpStatus.OK);
  });

  it.each([
    ["an empty", ""],
    ["a 129 character", "a".repeat(129)],
  ])("returns 400 for %s expectedImpact and keeps the character", async (_label, value) => {
    const { accessToken } = await context.registerVerifyAndLogin();
    const { characterId } = await createCharacterInBook(accessToken);

    const res = await deleteWithImpact(accessToken, characterId, value);

    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    const stored = await prisma.character.findUniqueOrThrow({ where: { id: characterId } });
    expect(stored.deletedAt).toBeNull();
  });

  it("returns 404 for another user's character even with its own fingerprint", async () => {
    const owner = await context.registerVerifyAndLogin();
    const intruder = await context.registerVerifyAndLogin({ email: "intruder@example.com" });
    const { characterId } = await createCharacterInBook(owner.accessToken);
    const preview = await getDeletionPreview(owner.accessToken, characterId);

    const res = await deleteWithImpact(
      intruder.accessToken,
      characterId,
      preview.body.expectedImpact,
    );

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    const stored = await prisma.character.findUniqueOrThrow({ where: { id: characterId } });
    expect(stored.deletedAt).toBeNull();
  });

  it("returns 404 for a missing character with an expectedImpact", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await deleteWithImpact(accessToken, MISSING_ID, "fingerprint");

    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});

type ConsentFixture = CharacterInBook & { accessToken: string; userId: string };

type ImpactCountKey = Exclude<keyof CharacterDeletionPreview, "expectedImpact" | "hiddenScope">;

type ImpactRowCase = {
  countKey: ImpactCountKey;
  hidden: string;
  hiddenCount: number;
  seed: (fixture: ConsentFixture, visibility: RowVisibility) => Promise<void>;
  visible: string;
  visibleCount: number;
};

type RowVisibility = "hidden" | "visible";

async function createConsentFixture(): Promise<ConsentFixture> {
  const { accessToken, userId } = await context.registerVerifyAndLogin();
  const inBook = await createCharacterInBook(accessToken);
  return { ...inBook, accessToken, userId };
}

async function keepOrTrashBook(
  token: string,
  bookId: string,
  visibility: RowVisibility,
): Promise<void> {
  if (visibility === "visible") {
    return;
  }
  await trashBook(token, bookId);
}

async function linkToNewBook(
  token: string,
  characterId: string,
  title: string,
): Promise<CharacterInBook> {
  const bookId = await createBook(token, { title });
  const res = await authed("post", `/api/books/${bookId}/characters`, token).send({
    bookProfile: bookProfile(),
    characterId,
    mode: "existing",
  });
  expect(res.status).toBe(HttpStatus.CREATED);
  const link = await prisma.bookCharacter.findFirstOrThrow({ where: { bookId, characterId } });
  return { bookCharacterId: link.id, bookId, characterId };
}

async function readDeletionPreview(
  token: string,
  characterId: string,
): Promise<CharacterDeletionPreview> {
  const res = await getDeletionPreview(token, characterId);
  expect(res.status).toBe(HttpStatus.OK);
  return CharacterDeletionPreviewSchema.parse(res.body);
}

async function seedHiddenRows(fixture: ConsentFixture): Promise<void> {
  for (const { seed } of IMPACT_ROW_CASES) {
    await seed(fixture, "hidden");
  }
}

async function trashBook(token: string, bookId: string): Promise<void> {
  const res = await authed("delete", `/api/books/${bookId}`, token);
  expect(res.status).toBe(HttpStatus.OK);
}

const ROW_VISIBILITY = {
  isSpoiler: { hidden: true, visible: false },
  noteKind: { hidden: "spoiler", visible: "visible" },
} as const;

const IMPACT_ROW_CASES: ImpactRowCase[] = [
  {
    countKey: "appearanceCount",
    hidden: "an appearance on a book moved to Trash",
    hiddenCount: 1,
    seed: async ({ accessToken, characterId }, visibility) => {
      const second = await linkToNewBook(accessToken, characterId, "Dune Messiah");
      await keepOrTrashBook(accessToken, second.bookId, visibility);
    },
    visible: "an appearance on an active book",
    visibleCount: 2,
  },
  {
    countKey: "factCount",
    hidden: "a fact on a book moved to Trash",
    hiddenCount: 0,
    seed: async ({ accessToken, characterId }, visibility) => {
      const second = await linkToNewBook(accessToken, characterId, "Children of Dune");
      await seedVisibleFact(second.bookCharacterId);
      await keepOrTrashBook(accessToken, second.bookId, visibility);
    },
    visible: "a fact on an active book",
    visibleCount: 1,
  },
  {
    countKey: "roleCount",
    hidden: "a role marked as a spoiler",
    hiddenCount: 0,
    seed: async ({ bookCharacterId }, visibility) => {
      await prisma.bookCharacterRole.create({
        data: {
          bookCharacterId,
          isSpoiler: ROW_VISIBILITY.isSpoiler[visibility],
          roleType: "protagonist",
        },
      });
    },
    visible: "an unmarked role",
    visibleCount: 1,
  },
  {
    countKey: "aliasCount",
    hidden: "an alias marked as a spoiler",
    hiddenCount: 0,
    seed: async ({ characterId }, visibility) => {
      await prisma.characterAlias.create({
        data: {
          characterId,
          isSpoiler: ROW_VISIBILITY.isSpoiler[visibility],
          name: "Usul",
          normalizedName: "usul",
        },
      });
    },
    visible: "an unmarked alias",
    visibleCount: 1,
  },
  {
    countKey: "aliasCount",
    hidden: "an alias on a book moved to Trash",
    hiddenCount: 0,
    seed: async ({ accessToken, characterId }, visibility) => {
      const bookId = await createBook(accessToken, { title: "God Emperor of Dune" });
      await prisma.characterAlias.create({
        data: { bookId, characterId, name: "Preacher", normalizedName: "preacher" },
      });
      await keepOrTrashBook(accessToken, bookId, visibility);
    },
    visible: "an alias on an active book",
    visibleCount: 1,
  },
  {
    countKey: "groupCount",
    hidden: "a membership in a group marked as a spoiler",
    hiddenCount: 0,
    seed: async ({ characterId, userId }, visibility) => {
      await prisma.characterGroup.create({
        data: {
          isSpoiler: ROW_VISIBILITY.isSpoiler[visibility],
          memberships: { create: { characterId } },
          name: "Fremen",
          normalizedName: "fremen",
          userId,
        },
      });
    },
    visible: "a membership in an unmarked group",
    visibleCount: 1,
  },
  {
    countKey: "theoryCount",
    hidden: "a theory marked as a spoiler",
    hiddenCount: 0,
    seed: async ({ characterId, userId }, visibility) => {
      await prisma.characterTheory.create({
        data: {
          characterId,
          isSpoiler: ROW_VISIBILITY.isSpoiler[visibility],
          text: "Paul becomes the Kwisatz Haderach",
          userId,
        },
      });
    },
    visible: "an unmarked theory",
    visibleCount: 1,
  },
  {
    countKey: "unlinkedNoteCount",
    hidden: "a linked note marked as a spoiler",
    hiddenCount: 0,
    seed: async ({ bookCharacterId, bookId, userId }, visibility) => {
      await seedLinkedNote({
        bookCharacterId,
        bookId,
        kind: ROW_VISIBILITY.noteKind[visibility],
        userId,
      });
    },
    visible: "an unmarked linked note",
    visibleCount: 1,
  },
];

describe("GET /api/characters/:characterId/deletion-preview hidden rows", () => {
  it.each(IMPACT_ROW_CASES)("leaves out $hidden and keeps the fingerprint", async (row) => {
    const fixture = await createConsentFixture();
    const before = await readDeletionPreview(fixture.accessToken, fixture.characterId);
    await row.seed(fixture, "hidden");

    const after = await readDeletionPreview(fixture.accessToken, fixture.characterId);

    expect(after[row.countKey]).toBe(row.hiddenCount);
    expect(after.expectedImpact).toBe(before.expectedImpact);
  });

  it.each(IMPACT_ROW_CASES)("counts $visible and changes the fingerprint", async (row) => {
    const fixture = await createConsentFixture();
    const before = await readDeletionPreview(fixture.accessToken, fixture.characterId);
    await row.seed(fixture, "visible");

    const after = await readDeletionPreview(fixture.accessToken, fixture.characterId);

    expect(after[row.countKey]).toBe(row.visibleCount);
    expect(after.expectedImpact).not.toBe(before.expectedImpact);
  });
});

describe("DELETE /api/characters/:characterId consent against hidden rows", () => {
  it.each(IMPACT_ROW_CASES)("accepts the earlier fingerprint after adding $hidden", async (row) => {
    const fixture = await createConsentFixture();
    const before = await readDeletionPreview(fixture.accessToken, fixture.characterId);
    await row.seed(fixture, "hidden");

    const res = await deleteWithImpact(
      fixture.accessToken,
      fixture.characterId,
      before.expectedImpact,
    );

    expect(res.status).toBe(HttpStatus.OK);
  });

  it.each(IMPACT_ROW_CASES)("returns 409 with the new count after adding $visible", async (row) => {
    const fixture = await createConsentFixture();
    const before = await readDeletionPreview(fixture.accessToken, fixture.characterId);
    await row.seed(fixture, "visible");

    const res = await deleteWithImpact(
      fixture.accessToken,
      fixture.characterId,
      before.expectedImpact,
    );

    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.body.code).toBe("character_impact_changed");
    const { preview } = CharacterImpactChangedDetailsSchema.parse(res.body.details);
    expect(preview[row.countKey]).toBe(row.visibleCount);
  });

  it("returns 409 without a fingerprint with a reader-safe preview that leaves out every hidden row", async () => {
    const fixture = await createConsentFixture();
    await seedHiddenRows(fixture);

    const res = await authed(
      "delete",
      `/api/characters/${fixture.characterId}?confirm=true`,
      fixture.accessToken,
    );
    const readerPreview = await readDeletionPreview(fixture.accessToken, fixture.characterId);

    expect(res.status).toBe(HttpStatus.CONFLICT);
    const { preview } = CharacterImpactChangedDetailsSchema.parse(res.body.details);
    expect(preview).toEqual(readerPreview);
    expect(preview).toMatchObject({
      aliasCount: 0,
      appearanceCount: 1,
      factCount: 0,
      groupCount: 0,
      roleCount: 0,
      theoryCount: 0,
      unlinkedNoteCount: 0,
    });
  });

  it("trashes a character without a fingerprint when every row it has is hidden", async () => {
    const fixture = await createConsentFixture();
    await seedHiddenRows(fixture);
    await trashBook(fixture.accessToken, fixture.bookId);

    const res = await authed(
      "delete",
      `/api/characters/${fixture.characterId}?confirm=true`,
      fixture.accessToken,
    );

    expect(res.status).toBe(HttpStatus.OK);
  });
});
