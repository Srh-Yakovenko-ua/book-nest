import type { INestApplication } from "@nestjs/common";

import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";
import type { TagsUsageFixtures } from "./tags-usage.fixtures.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { TagsModule } from "../tags.module.js";
import { createTagsUsageFixtures } from "./tags-usage.fixtures.js";

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let seed: TagsUsageFixtures;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, TagsModule]);
  app = context.app;
  prisma = app.get(PrismaService);
  seed = createTagsUsageFixtures(prisma);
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

const HIDDEN_AT = new Date("2026-01-15T00:00:00.000Z");
const MISSING_UUID = "00000000-0000-4000-8000-000000000000";

type LinkedTag = {
  bookIds: string[];
  characterIds: string[];
  tagId: string;
};

function deleteTag(accessToken: string, id: string): request.Test {
  return request(app.getHttpServer())
    .delete(`/api/tags/${id}`)
    .set("Authorization", `Bearer ${accessToken}`);
}

async function deleteTagAsPreviewed(accessToken: string, id: string): Promise<request.Response> {
  const preview = await getPreview(accessToken, id);
  expect(preview.status).toBe(200);
  return deleteTagWithImpact(accessToken, id, preview.body.expectedImpact);
}

function deleteTagWithImpact(
  accessToken: string,
  id: string,
  expectedImpact: string,
): request.Test {
  return request(app.getHttpServer())
    .delete(`/api/tags/${id}`)
    .query({ expectedImpact })
    .set("Authorization", `Bearer ${accessToken}`);
}

function getCatalog(accessToken: string): request.Test {
  return request(app.getHttpServer())
    .get("/api/tags/catalog")
    .set("Authorization", `Bearer ${accessToken}`);
}

function getPreview(accessToken: string, id: string): request.Test {
  return request(app.getHttpServer())
    .get(`/api/tags/${id}/deletion-preview`)
    .set("Authorization", `Bearer ${accessToken}`);
}

async function seedLateHiddenLinks(userId: string, tagId: string): Promise<void> {
  const trashedBook = await seed.book({ deletedAt: HIDDEN_AT, userId });
  const archivedCharacter = await seed.character({
    archivedAt: HIDDEN_AT,
    name: "Late archived",
    userId,
  });
  await seed.tagBooks({ bookIds: [trashedBook.id], tagId });
  await seed.tagCharacters({ characterIds: [archivedCharacter.id], tagId });
}

async function seedTagWithVisibleAndHiddenLinks(userId: string): Promise<LinkedTag> {
  const visibleBook = await seed.book({ readingStatus: "finished", userId });
  const trashedBook = await seed.book({ deletedAt: HIDDEN_AT, userId });
  const visibleCharacter = await seed.character({ name: "Paul", userId });
  const archivedCharacter = await seed.character({
    archivedAt: HIDDEN_AT,
    name: "Archived",
    userId,
  });
  const deletedCharacter = await seed.character({
    deletedAt: HIDDEN_AT,
    name: "Deleted",
    userId,
  });
  await seed.appearIn({
    bookIds: [visibleBook.id, trashedBook.id],
    characterId: visibleCharacter.id,
  });
  const tag = await seed.tag({ name: "doomed", userId });
  const bookIds = [visibleBook.id, trashedBook.id];
  const characterIds = [visibleCharacter.id, archivedCharacter.id, deletedCharacter.id];
  await seed.tagBooks({ bookIds, tagId: tag.id });
  await seed.tagCharacters({ characterIds, tagId: tag.id });
  return { bookIds, characterIds, tagId: tag.id };
}

describe("GET /api/tags/:id/deletion-preview", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer()).get(
      `/api/tags/${MISSING_UUID}/deletion-preview`,
    );

    expect(res.status).toBe(401);
  });

  it("B-DEL-P-01 counts every visible book and character link", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const books = [await seed.book({ userId }), await seed.book({ userId })];
    const characters = [
      await seed.character({ name: "Paul", userId }),
      await seed.character({ name: "Chani", userId }),
      await seed.character({ name: "Stilgar", userId }),
    ];
    const tag = await seed.tag({ name: "desert", userId });
    await seed.tagBooks({ bookIds: books.map((book) => book.id), tagId: tag.id });
    await seed.tagCharacters({
      characterIds: characters.map((character) => character.id),
      tagId: tag.id,
    });

    const res = await getPreview(accessToken, tag.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      bookLinksCount: 2,
      characterLinksCount: 3,
      expectedImpact: expect.any(String),
    });
  });

  it("B-DEL-P-02 leaves out links to a trashed book and archived or trashed characters", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    const catalog = await getCatalog(accessToken);
    const res = await getPreview(accessToken, tagId);

    expect(catalog.body.items[0]).toMatchObject({ booksCount: 1, charactersCount: 1 });
    expect(res.body).toEqual({
      bookLinksCount: 1,
      characterLinksCount: 1,
      expectedImpact: expect.any(String),
    });
  });

  it("B-DEL-P-01 returns zero counts for an unused tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tag = await seed.tag({ name: "lonely", userId });

    const res = await getPreview(accessToken, tag.id);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      bookLinksCount: 0,
      characterLinksCount: 0,
      expectedImpact: expect.any(String),
    });
  });

  it("B-DEL-P-03 returns 404 for another user's tag", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(stranger.userId);

    const res = await getPreview(owner.accessToken, tagId);

    expect(res.status).toBe(404);
    expect(res.body).not.toHaveProperty("bookLinksCount");
  });

  it("B-DEL-P-03 returns 404 for a missing tag", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await getPreview(accessToken, MISSING_UUID);

    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/tags/:id integrity", () => {
  it("B-DEL-04 returns 204 with an empty body", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    const res = await deleteTagAsPreviewed(accessToken, tagId);

    expect(res.status).toBe(204);
    expect(res.text).toBe("");
  });

  it("B-DEL-01 removes the tag with all its book and character links, including hidden ones", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    await deleteTagAsPreviewed(accessToken, tagId);

    expect(await prisma.tag.count({ where: { id: tagId } })).toBe(0);
    expect(await prisma.bookTag.count({ where: { tagId } })).toBe(0);
    expect(await prisma.characterTag.count({ where: { tagId } })).toBe(0);
  });

  it("B-DEL-02 / I-BOOK-02 keeps every previously tagged book, trashed ones included", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { bookIds, tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    await deleteTagAsPreviewed(accessToken, tagId);

    expect(await prisma.book.count({ where: { id: { in: bookIds } } })).toBe(2);
  });

  it("B-DEL-02 / I-CHAR-04 keeps every previously tagged character and its book appearances", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { characterIds, tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    await deleteTagAsPreviewed(accessToken, tagId);

    expect(await prisma.character.count({ where: { id: { in: characterIds } } })).toBe(3);
    expect(await prisma.bookCharacter.count({ where: { characterId: { in: characterIds } } })).toBe(
      2,
    );
  });

  it("B-DEL-02 leaves another tag's links on the same book and character untouched", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { bookIds, characterIds, tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const survivor = await seed.tag({ name: "survivor", userId });
    await seed.tagBooks({ bookIds, tagId: survivor.id });
    await seed.tagCharacters({ characterIds, tagId: survivor.id });

    await deleteTagAsPreviewed(accessToken, tagId);

    const preview = await getPreview(accessToken, survivor.id);
    expect(preview.body).toEqual({
      bookLinksCount: 1,
      characterLinksCount: 1,
      expectedImpact: expect.any(String),
    });
  });

  it("B-DEL-03 refuses with 409 and keeps every link when links were added after the preview was read", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);
    const lateBook = await seed.book({ userId });
    const lateCharacter = await seed.character({ name: "Late", userId });
    await seed.tagBooks({ bookIds: [lateBook.id], tagId });
    await seed.tagCharacters({ characterIds: [lateCharacter.id], tagId });

    const res = await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);

    expect(preview.body).toMatchObject({ bookLinksCount: 1, characterLinksCount: 1 });
    expect(res.status).toBe(409);
    expect(res.body.details.preview).toMatchObject({ bookLinksCount: 2, characterLinksCount: 2 });
    expect(await prisma.bookTag.count({ where: { tagId } })).toBe(3);
    expect(await prisma.characterTag.count({ where: { tagId } })).toBe(4);
  });

  it("returns 404 and keeps the links when deleting another user's tag", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(stranger.userId);

    const res = await deleteTag(owner.accessToken, tagId);

    expect(res.status).toBe(404);
    expect(await prisma.characterTag.count({ where: { tagId } })).toBe(3);
  });
});

describe("DELETE /api/tags/:id without expectedImpact", () => {
  it("returns 409 tag_impact_changed with the current preview for a linked tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    const res = await deleteTag(accessToken, tagId);
    const fresh = await getPreview(accessToken, tagId);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("tag_impact_changed");
    expect(res.body.details.preview).toEqual(fresh.body);
    expect(fresh.body).toMatchObject({ bookLinksCount: 1, characterLinksCount: 1 });
  });

  it("keeps the tag and every link when a linked tag is deleted without expectedImpact", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    await deleteTag(accessToken, tagId);

    expect(await prisma.tag.count({ where: { id: tagId } })).toBe(1);
    expect(await prisma.bookTag.count({ where: { tagId } })).toBe(2);
    expect(await prisma.characterTag.count({ where: { tagId } })).toBe(3);
  });

  it("returns 204 and removes a tag linked only to a trashed book and an archived character", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const trashedBook = await seed.book({ deletedAt: HIDDEN_AT, userId });
    const archivedCharacter = await seed.character({
      archivedAt: HIDDEN_AT,
      name: "Archived",
      userId,
    });
    const tag = await seed.tag({ name: "hidden only", userId });
    await seed.tagBooks({ bookIds: [trashedBook.id], tagId: tag.id });
    await seed.tagCharacters({ characterIds: [archivedCharacter.id], tagId: tag.id });

    const res = await deleteTag(accessToken, tag.id);

    expect(res.status).toBe(204);
    expect(await prisma.tag.count({ where: { id: tag.id } })).toBe(0);
    expect(await prisma.bookTag.count({ where: { tagId: tag.id } })).toBe(0);
    expect(await prisma.characterTag.count({ where: { tagId: tag.id } })).toBe(0);
  });

  it("returns 204 and removes an unused tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tag = await seed.tag({ name: "lonely", userId });

    const res = await deleteTag(accessToken, tag.id);

    expect(res.status).toBe(204);
    expect(await prisma.tag.count({ where: { id: tag.id } })).toBe(0);
  });
});

describe("DELETE /api/tags/:id?expectedImpact", () => {
  it("returns 204 and removes the links when the impact matches the preview", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);

    const res = await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);

    expect(res.status).toBe(204);
    expect(await prisma.bookTag.count({ where: { tagId } })).toBe(0);
    expect(await prisma.characterTag.count({ where: { tagId } })).toBe(0);
  });

  it("keeps the tagged books and characters after a confirmed delete", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { bookIds, characterIds, tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);

    await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);

    expect(await prisma.book.count({ where: { id: { in: bookIds } } })).toBe(2);
    expect(await prisma.character.count({ where: { id: { in: characterIds } } })).toBe(3);
  });

  it("changes the preview fingerprint when a book link is added", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const before = await getPreview(accessToken, tagId);
    const lateBook = await seed.book({ userId });
    await seed.tagBooks({ bookIds: [lateBook.id], tagId });

    const after = await getPreview(accessToken, tagId);

    expect(after.body.expectedImpact).not.toBe(before.body.expectedImpact);
  });

  it("returns 409 tag_impact_changed with the fresh preview when a book link was added after the preview", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);
    const lateBook = await seed.book({ userId });
    await seed.tagBooks({ bookIds: [lateBook.id], tagId });

    const res = await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);
    const fresh = await getPreview(accessToken, tagId);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe("tag_impact_changed");
    expect(res.body.details.preview).toEqual(fresh.body);
    expect(fresh.body).toMatchObject({ bookLinksCount: 2, characterLinksCount: 1 });
  });

  it("keeps the tag and every link when the delete is rejected as changed", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);
    const lateBook = await seed.book({ userId });
    await seed.tagBooks({ bookIds: [lateBook.id], tagId });

    await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);

    expect(await prisma.tag.count({ where: { id: tagId } })).toBe(1);
    expect(await prisma.bookTag.count({ where: { tagId } })).toBe(3);
    expect(await prisma.characterTag.count({ where: { tagId } })).toBe(3);
  });

  it("changes the preview fingerprint when a visible character link is added", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const before = await getPreview(accessToken, tagId);
    const lateCharacter = await seed.character({ name: "Late", userId });
    await seed.tagCharacters({ characterIds: [lateCharacter.id], tagId });

    const after = await getPreview(accessToken, tagId);

    expect(after.body.expectedImpact).not.toBe(before.body.expectedImpact);
  });

  it("returns 409 with the new counts when a visible character link was added after the preview", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);
    const lateCharacter = await seed.character({ name: "Late", userId });
    await seed.tagCharacters({ characterIds: [lateCharacter.id], tagId });

    const res = await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);

    expect(res.status).toBe(409);
    expect(res.body.details.preview).toMatchObject({ bookLinksCount: 1, characterLinksCount: 2 });
  });

  it("keeps the preview counts and fingerprint when a link to a trashed book is added", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const before = await getPreview(accessToken, tagId);
    const lateTrashedBook = await seed.book({ deletedAt: HIDDEN_AT, userId });
    await seed.tagBooks({ bookIds: [lateTrashedBook.id], tagId });

    const after = await getPreview(accessToken, tagId);

    expect(after.body).toEqual({
      bookLinksCount: 1,
      characterLinksCount: 1,
      expectedImpact: before.body.expectedImpact,
    });
  });

  it("keeps the preview counts and fingerprint when a link to an archived character is added", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const before = await getPreview(accessToken, tagId);
    const lateArchivedCharacter = await seed.character({
      archivedAt: HIDDEN_AT,
      name: "Late archived",
      userId,
    });
    await seed.tagCharacters({ characterIds: [lateArchivedCharacter.id], tagId });

    const after = await getPreview(accessToken, tagId);

    expect(after.body).toEqual({
      bookLinksCount: 1,
      characterLinksCount: 1,
      expectedImpact: before.body.expectedImpact,
    });
  });

  it("returns 204 for the earlier fingerprint when only hidden links were added after the preview", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);
    await seedLateHiddenLinks(userId, tagId);

    const res = await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);

    expect(res.status).toBe(204);
  });

  it("removes every hidden link row, late ones included, when the delete is consented", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);
    const preview = await getPreview(accessToken, tagId);
    await seedLateHiddenLinks(userId, tagId);

    await deleteTagWithImpact(accessToken, tagId, preview.body.expectedImpact);

    expect(await prisma.bookTag.count({ where: { tagId } })).toBe(0);
    expect(await prisma.characterTag.count({ where: { tagId } })).toBe(0);
  });

  it("returns 404 for another user's tag even with a matching fingerprint", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(stranger.userId);
    const strangerPreview = await getPreview(stranger.accessToken, tagId);

    const res = await deleteTagWithImpact(
      owner.accessToken,
      tagId,
      strangerPreview.body.expectedImpact,
    );

    expect(res.status).toBe(404);
    expect(await prisma.bookTag.count({ where: { tagId } })).toBe(2);
  });

  it("returns 400 for an empty expectedImpact", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    const res = await deleteTagWithImpact(accessToken, tagId, "");

    expect(res.status).toBe(400);
    expect(await prisma.tag.count({ where: { id: tagId } })).toBe(1);
  });

  it("returns 400 for an expectedImpact longer than 128 characters", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const { tagId } = await seedTagWithVisibleAndHiddenLinks(userId);

    const res = await deleteTagWithImpact(accessToken, tagId, "a".repeat(129));

    expect(res.status).toBe(400);
    expect(await prisma.tag.count({ where: { id: tagId } })).toBe(1);
  });
});
