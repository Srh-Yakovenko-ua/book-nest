import type { INestApplication } from "@nestjs/common";

import { isEqual } from "date-fns";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { TagsRepository } from "../infrastructure/tags.repository.js";
import { TagsModule } from "../tags.module.js";

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let tagsRepository: TagsRepository;

beforeAll(async () => {
  context = await createAuthTestContext([AuthModule, TagsModule]);
  app = context.app;
  prisma = app.get(PrismaService);
  tagsRepository = app.get(TagsRepository);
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

const MISSING_UUID = "00000000-0000-4000-8000-000000000000";
const INVALID_TAG_COLORS = ["#A96E47", "crimson"];

function createTag(accessToken: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .post("/api/tags")
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

function deleteTag(accessToken: string, id: string): request.Test {
  return request(app.getHttpServer())
    .delete(`/api/tags/${id}`)
    .set("Authorization", `Bearer ${accessToken}`);
}

function getDeletionPreview(accessToken: string, id: string): request.Test {
  return request(app.getHttpServer())
    .get(`/api/tags/${id}/deletion-preview`)
    .set("Authorization", `Bearer ${accessToken}`);
}

function searchTags(accessToken: string, search?: string): request.Test {
  const path = search === undefined ? "/api/tags" : `/api/tags?search=${search}`;
  return request(app.getHttpServer()).get(path).set("Authorization", `Bearer ${accessToken}`);
}

function updateTag(accessToken: string, id: string, body: Record<string, unknown>): request.Test {
  return request(app.getHttpServer())
    .patch(`/api/tags/${id}`)
    .set("Authorization", `Bearer ${accessToken}`)
    .send(body);
}

describe("POST /api/tags", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer()).post("/api/tags").send({ name: "slow burn" });

    expect(res.status).toBe(401);
  });

  it("creates a tag and returns the enriched catalog view with the default type", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createTag(accessToken, { name: "Slow Burn" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      color: null,
      description: null,
      name: "Slow Burn",
      normalizedName: "slow burn",
      type: "custom",
    });
    expect(Object.keys(res.body).sort()).toEqual([
      "color",
      "createdAt",
      "description",
      "id",
      "lastUsedAt",
      "name",
      "normalizedName",
      "type",
      "updatedAt",
    ]);
  });

  it("persists type, color and description", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createTag(accessToken, {
      color: "terracotta",
      description: "moody university vibes",
      name: "dark academia",
      type: "atmosphere",
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      color: "terracotta",
      description: "moody university vibes",
      type: "atmosphere",
    });
  });

  it.each(INVALID_TAG_COLORS)("B-MUT rejects the non-palette color %s with 400", async (color) => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createTag(accessToken, { color, name: "dark academia" });

    expect(res.status).toBe(400);
    expect(await prisma.tag.count()).toBe(0);
  });

  it("B-MUT accepts a palette color", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createTag(accessToken, { color: "sage", name: "dark academia" });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ color: "sage" });
  });

  it("rejects a name shorter than two characters", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createTag(accessToken, { name: "a" });

    expect(res.status).toBe(400);
  });

  it("rejects a name longer than 40 characters", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createTag(accessToken, { name: "x".repeat(41) });

    expect(res.status).toBe(400);
  });

  it("rejects a description longer than 300 characters", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await createTag(accessToken, { description: "d".repeat(301), name: "cozy" });

    expect(res.status).toBe(400);
  });

  it("returns 409 for a duplicate normalized name for the same user", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();
    await createTag(accessToken, { name: "Slow Burn" });

    const res = await createTag(accessToken, { name: "  slow   burn " });

    expect(res.status).toBe(409);
  });

  it("lets a different user create a tag with the same normalized name", async () => {
    const owner = await context.registerVerifyAndLogin();
    const other = await context.registerVerifyAndLogin({
      email: "other@example.com",
      nickname: "other",
    });
    await createTag(owner.accessToken, { name: "slow burn" });

    const res = await createTag(other.accessToken, { name: "slow burn" });

    expect(res.status).toBe(201);
  });
});

describe("PATCH /api/tags/:id", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer())
      .patch(`/api/tags/${MISSING_UUID}`)
      .send({ name: "renamed" });

    expect(res.status).toBe(401);
  });

  it("renames an owned tag and returns the updated catalog view", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tag = await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId },
    });

    const res = await updateTag(accessToken, tag.id, { name: "Cozy Mystery", type: "trope" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      name: "Cozy Mystery",
      normalizedName: "cozy mystery",
      type: "trope",
    });
  });

  it("clears color and description when set to null", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tag = await prisma.tag.create({
      data: {
        color: "terracotta",
        description: "old",
        name: "dark academia",
        normalizedName: "dark academia",
        userId,
      },
    });

    const res = await updateTag(accessToken, tag.id, { color: null, description: null });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ color: null, description: null });
  });

  it.each(INVALID_TAG_COLORS)(
    "B-MUT rejects the non-palette color %s with 400 and keeps the stored color",
    async (color) => {
      const { accessToken, userId } = await context.registerVerifyAndLogin();
      const tag = await prisma.tag.create({
        data: {
          color: "terracotta",
          name: "dark academia",
          normalizedName: "dark academia",
          userId,
        },
      });

      const res = await updateTag(accessToken, tag.id, { color });

      expect(res.status).toBe(400);
      const stored = await prisma.tag.findUniqueOrThrow({ where: { id: tag.id } });
      expect(stored.color).toBe("terracotta");
    },
  );

  it("B-MUT updates to a palette color", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tag = await prisma.tag.create({
      data: { color: "terracotta", name: "dark academia", normalizedName: "dark academia", userId },
    });

    const res = await updateTag(accessToken, tag.id, { color: "lavender" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ color: "lavender" });
  });

  it("returns 409 when the rename collides with another tag of the same user", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    await prisma.tag.create({
      data: { name: "slow burn", normalizedName: "slow burn", userId },
    });
    const tag = await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId },
    });

    const res = await updateTag(accessToken, tag.id, { name: "Slow Burn" });

    expect(res.status).toBe(409);
  });

  it("allows a case-only rename of the same tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tag = await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId },
    });

    const res = await updateTag(accessToken, tag.id, { name: "Dark Academia" });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ name: "Dark Academia", normalizedName: "dark academia" });
  });

  it("returns 404 and keeps the tag when editing another user's tag", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const strangerTag = await prisma.tag.create({
      data: { name: "secret tag", normalizedName: "secret tag", userId: stranger.userId },
    });

    const res = await updateTag(owner.accessToken, strangerTag.id, { name: "stolen" });

    expect(res.status).toBe(404);
    const unchanged = await prisma.tag.findUnique({ where: { id: strangerTag.id } });
    expect(unchanged?.name).toBe("secret tag");
  });
});

describe("GET /api/tags", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer()).get("/api/tags");

    expect(res.status).toBe(401);
  });

  it("returns a paginator of the caller's own tags as id, name and color", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId },
    });

    const res = await searchTags(accessToken);

    expect(res.status).toBe(200);
    expect(res.body.totalCount).toBe(1);
    expect(res.body.items[0]).toMatchObject({ name: "dark academia" });
    expect(Object.keys(res.body.items[0]).sort()).toEqual(["color", "id", "name"]);
  });

  it("filters by a case-insensitive search term", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    await prisma.tag.createMany({
      data: [
        { name: "dark academia", normalizedName: "dark academia", userId },
        { name: "slow burn", normalizedName: "slow burn", userId },
      ],
    });

    const res = await searchTags(accessToken, "DARK");

    const names = res.body.items.map((tag: { name: string }) => tag.name);
    expect(names).toEqual(["dark academia"]);
  });

  it("matches a term that only appears in a tag's description", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    await prisma.tag.createMany({
      data: [
        {
          description: "moody university vibes",
          name: "dark academia",
          normalizedName: "dark academia",
          userId,
        },
        { name: "slow burn", normalizedName: "slow burn", userId },
      ],
    });

    const res = await searchTags(accessToken, "university");

    const names = res.body.items.map((tag: { name: string }) => tag.name);
    expect(names).toEqual(["dark academia"]);
  });

  it("does not return another user's tags", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    await prisma.tag.create({
      data: { name: "secret tag", normalizedName: "secret tag", userId: stranger.userId },
    });

    const res = await searchTags(owner.accessToken);

    expect(res.body.totalCount).toBe(0);
    expect(res.body.items).toHaveLength(0);
  });

  it("returns only the requested tags with their colors when ids are given", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const vampires = await prisma.tag.create({
      data: { color: "lavender", name: "вампіри", normalizedName: "вампіри", userId: owner.userId },
    });
    const witches = await prisma.tag.create({
      data: { color: "sky", name: "відьми", normalizedName: "відьми", userId: owner.userId },
    });
    await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId: owner.userId },
    });
    const strangerTag = await prisma.tag.create({
      data: { name: "secret tag", normalizedName: "secret tag", userId: stranger.userId },
    });

    const res = await request(app.getHttpServer())
      .get("/api/tags")
      .query({ ids: [vampires.id, witches.id, strangerTag.id] })
      .set("Authorization", `Bearer ${owner.accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.totalCount).toBe(2);
    expect(res.body.items).toEqual([
      { color: "lavender", id: vampires.id, name: "вампіри" },
      { color: "sky", id: witches.id, name: "відьми" },
    ]);
  });

  it("rejects an id that is not a UUID", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await request(app.getHttpServer())
      .get("/api/tags?ids=not-a-uuid")
      .set("Authorization", `Bearer ${accessToken}`);

    expect(res.status).toBe(400);
  });

  it("paginates results across pages", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    await prisma.tag.createMany({
      data: [
        { name: "tag a", normalizedName: "tag a", userId },
        { name: "tag b", normalizedName: "tag b", userId },
        { name: "tag c", normalizedName: "tag c", userId },
      ],
    });

    const firstPage = await searchTags(accessToken).query({ pageNumber: 1, pageSize: 2 });
    const secondPage = await searchTags(accessToken).query({ pageNumber: 2, pageSize: 2 });

    expect(firstPage.body.totalCount).toBe(3);
    expect(firstPage.body.pagesCount).toBe(2);
    expect(firstPage.body.items).toHaveLength(2);
    expect(secondPage.body.items).toHaveLength(1);
  });

  it("B-PICK-01 keeps the search, pageNumber and pageSize picker contract", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    await prisma.tag.createMany({
      data: [
        { name: "dark academia", normalizedName: "dark academia", userId },
        { name: "dark fantasy", normalizedName: "dark fantasy", userId },
        { name: "slow burn", normalizedName: "slow burn", userId },
      ],
    });

    const res = await searchTags(accessToken, "dark").query({ pageNumber: 1, pageSize: 1 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pagesCount: 2, pageSize: 1, totalCount: 2 });
    expect(res.body.items).toHaveLength(1);
  });

  it("B-PICK-02 returns only id, name and color for a tag used by books and characters", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const book = await prisma.book.create({ data: { title: "Dune", userId } });
    const character = await prisma.character.create({
      data: { name: "Paul", normalizedName: "paul", userId },
    });
    const tag = await prisma.tag.create({
      data: { color: "sky", name: "chosen one", normalizedName: "chosen one", userId },
    });
    await prisma.bookTag.create({ data: { bookId: book.id, tagId: tag.id } });
    await prisma.characterTag.create({ data: { characterId: character.id, tagId: tag.id } });

    const res = await searchTags(accessToken);

    expect(res.body.items).toEqual([{ color: "sky", id: tag.id, name: "chosen one" }]);
  });
});

describe("DELETE /api/tags/:id", () => {
  it("returns 401 when no Authorization header is present", async () => {
    const res = await request(app.getHttpServer()).delete(`/api/tags/${MISSING_UUID}`);

    expect(res.status).toBe(401);
  });

  it("returns 204 and removes the tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tag = await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId },
    });

    const res = await deleteTag(accessToken, tag.id);

    expect(res.status).toBe(204);
    expect(await prisma.tag.count({ where: { id: tag.id } })).toBe(0);
  });

  it("cascades to book_tags but leaves the book when its tag is deleted", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const author = await prisma.author.create({
      data: { name: "Frank Herbert", normalizedName: "frank herbert", userId },
    });
    const book = await prisma.book.create({
      data: {
        authors: { create: [{ authorId: author.id, position: 0 }] },
        title: "Dune",
        userId,
      },
    });
    const tag = await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId },
    });
    await prisma.bookTag.create({ data: { bookId: book.id, tagId: tag.id } });
    const preview = await getDeletionPreview(accessToken, tag.id);

    const res = await deleteTag(accessToken, tag.id).query({
      expectedImpact: preview.body.expectedImpact,
    });

    expect(res.status).toBe(204);
    expect(await prisma.bookTag.count({ where: { tagId: tag.id } })).toBe(0);
    expect(await prisma.book.count({ where: { id: book.id } })).toBe(1);
  });

  it("returns 404 when the tag does not exist", async () => {
    const { accessToken } = await context.registerVerifyAndLogin();

    const res = await deleteTag(accessToken, MISSING_UUID);

    expect(res.status).toBe(404);
  });

  it("returns 404 and keeps the tag when deleting another user's tag", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const strangerTag = await prisma.tag.create({
      data: { name: "secret tag", normalizedName: "secret tag", userId: stranger.userId },
    });

    const res = await deleteTag(owner.accessToken, strangerTag.id);

    expect(res.status).toBe(404);
    expect(await prisma.tag.count({ where: { id: strangerTag.id } })).toBe(1);
  });
});

describe("TagsRepository.touchLastUsed", () => {
  it("stamps lastUsedAt without bumping updatedAt", async () => {
    const { userId } = await context.registerVerifyAndLogin();
    const created = await prisma.tag.create({
      data: { name: "dark academia", normalizedName: "dark academia", userId },
    });
    expect(created.lastUsedAt).toBeNull();

    await tagsRepository.touchLastUsed({ tagIds: [created.id], usedAt: new Date(), userId });

    const touched = await prisma.tag.findUniqueOrThrow({ where: { id: created.id } });
    expect(touched.lastUsedAt).not.toBeNull();
    expect(isEqual(touched.updatedAt, created.updatedAt)).toBe(true);
  });

  it("does not stamp a tag owned by another user", async () => {
    const owner = await context.registerVerifyAndLogin();
    const stranger = await context.registerVerifyAndLogin({
      email: "stranger@example.com",
      nickname: "stranger",
    });
    const strangerTag = await prisma.tag.create({
      data: { name: "secret tag", normalizedName: "secret tag", userId: stranger.userId },
    });

    await tagsRepository.touchLastUsed({
      tagIds: [strangerTag.id],
      usedAt: new Date(),
      userId: owner.userId,
    });

    const unchanged = await prisma.tag.findUniqueOrThrow({ where: { id: strangerTag.id } });
    expect(unchanged.lastUsedAt).toBeNull();
  });
});
