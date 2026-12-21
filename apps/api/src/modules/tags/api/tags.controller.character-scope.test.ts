import type { INestApplication } from "@nestjs/common";

import { HttpStatus } from "@nestjs/common";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AuthTestContext } from "../../../test/auth-test-context.js";
import type { TagsUsageFixtures } from "./tags-usage.fixtures.js";

import { PrismaService } from "../../../core/database/prisma.service.js";
import { createAuthTestContext } from "../../../test/auth-test-context.js";
import { truncateAllTables } from "../../../test/truncate.js";
import { AuthModule } from "../../auth/auth.module.js";
import { BooksModule } from "../../books/books.module.js";
import { CharactersModule } from "../../characters/characters.module.js";
import { StoragePort } from "../../media/domain/storage.port.js";
import { createTagsUsageFixtures } from "./tags-usage.fixtures.js";

const HIDDEN_AT = new Date("2026-01-15T00:00:00.000Z");

const storageStub = {
  delete: (): Promise<void> => Promise.resolve(),
  get: (): Promise<Buffer> => Promise.resolve(Buffer.alloc(0)),
  publicUrl: (key: string): string => `http://test.local/${key}`,
  put: (): Promise<void> => Promise.resolve(),
};

let context: AuthTestContext;
let app: INestApplication;
let prisma: PrismaService;
let seed: TagsUsageFixtures;

beforeAll(async () => {
  context = await createAuthTestContext(
    [AuthModule, BooksModule, CharactersModule],
    [{ provide: StoragePort, useValue: storageStub }],
  );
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

function read(path: string, token: string): request.Test {
  return request(app.getHttpServer()).get(path).set("Authorization", `Bearer ${token}`);
}

async function seedTaggedCast(userId: string): Promise<string> {
  const finished = await seed.book({ readingStatus: "finished", title: "Finished", userId });
  const started = await seed.book({ readingStatus: "reading", title: "Started", userId });
  const untouched = await seed.book({ readingStatus: "reading", title: "Untouched", userId });
  const unread = await seed.book({ title: "Unread", userId });
  const trashed = await seed.book({ deletedAt: HIDDEN_AT, title: "Trashed", userId });
  await prisma.bookReadingProgress.create({ data: { bookId: started.id, currentPage: 12 } });

  const placements = [
    { bookIds: [finished.id], name: "Met in a finished book" },
    { bookIds: [started.id], name: "Met in a started book" },
    { bookIds: [unread.id, finished.id], name: "Met in one of two books" },
    { bookIds: [trashed.id], name: "Only in a trashed book" },
    { bookIds: [], name: "Without a book" },
    { bookIds: [unread.id], name: "Hidden in an unread book" },
    { bookIds: [untouched.id], name: "Hidden before the first page" },
  ];
  const characterIds: string[] = [];
  for (const { bookIds, name } of placements) {
    const character = await seed.character({ name, userId });
    await seed.appearIn({ bookIds, characterId: character.id });
    characterIds.push(character.id);
  }
  const tag = await seed.tag({ name: "cast", userId });
  await seed.tagCharacters({ characterIds, tagId: tag.id });
  return tag.id;
}

describe("tag character counts and the character catalog", () => {
  it("counts exactly the characters the catalog lists for the tag", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const tagId = await seedTaggedCast(userId);

    const characters = await read(`/api/characters?tagId=${tagId}`, accessToken);
    const allCharacters = await read("/api/characters", accessToken);
    const catalog = await read("/api/tags/catalog", accessToken);
    const summary = await read("/api/tags/summary", accessToken);

    expect(characters.status).toBe(HttpStatus.OK);
    expect(characters.body.totalCount).toBe(5);
    expect(catalog.body.items[0]).toMatchObject({ charactersCount: 5, usageCount: 5 });
    expect(summary.body).toMatchObject({
      taggedCharactersCount: characters.body.totalCount,
      totalCharactersCount: allCharacters.body.totalCount,
    });
  });

  it("does not reveal through the quick filters a tag used only by hidden characters", async () => {
    const { accessToken, userId } = await context.registerVerifyAndLogin();
    const unread = await seed.book({ title: "Unread", userId });
    const surprise = await seed.character({ name: "Surprise", userId });
    await seed.appearIn({ bookIds: [unread.id], characterId: surprise.id });
    const tag = await seed.tag({ name: "traitor", userId });
    await seed.tagCharacters({ characterIds: [surprise.id], tagId: tag.id });

    const facets = await read("/api/tags/catalog/facets", accessToken);
    const withCharacters = await read("/api/tags/catalog?filter=characters", accessToken);

    expect(facets.body.quickCounts).toEqual({
      all: 1,
      books: 0,
      characters: 0,
      unused: 1,
      used: 0,
    });
    expect(withCharacters.body.totalCount).toBe(0);
  });
});
