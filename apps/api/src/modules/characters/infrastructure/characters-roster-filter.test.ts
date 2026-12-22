import { BookCharactersQuerySchema } from "@app/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../core/database/prisma.service.js";

import { fakeOf } from "../../../test/fake.js";
import { UNGATED_ROSTER_VISIBILITY } from "../domain/reading-context-window.js";
import { CharactersRepository } from "./characters.repository.js";

const BOOK_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const PAUL_ID = "33333333-3333-4333-8333-333333333301";
const JESSICA_ID = "33333333-3333-4333-8333-333333333302";
const PAGE_SIZE_MAX = 100;

function buildRepository() {
  const count = vi.fn().mockResolvedValue(0);
  const findMany = vi.fn().mockResolvedValue([]);
  const prisma: unknown = { bookCharacter: { count, findMany } };
  return {
    count,
    findMany,
    repository: new CharactersRepository(fakeOf<PrismaService>(prisma as Partial<PrismaService>)),
  };
}

function rosterFilter(overrides: { characterIds?: string[]; search?: string } = {}) {
  return {
    bookId: BOOK_ID,
    characterIds: overrides.characterIds,
    favoritesOnly: true,
    importance: [],
    povOnly: false,
    search: overrides.search,
    userId: USER_ID,
    visibility: UNGATED_ROSTER_VISIBILITY,
  };
}

describe("BookCharactersQuerySchema characterIds", () => {
  it("parses a comma separated selection", () => {
    const query = BookCharactersQuerySchema.parse({ characterIds: `${PAUL_ID},${JESSICA_ID}` });

    expect(query.characterIds).toEqual([PAUL_ID, JESSICA_ID]);
  });

  it("tells an omitted selection from an empty one", () => {
    expect(BookCharactersQuerySchema.parse({}).characterIds).toBeUndefined();
    expect(BookCharactersQuerySchema.parse({ characterIds: "" }).characterIds).toEqual([]);
  });

  it("covers the largest selection with one page and rejects anything bigger", () => {
    const largest = Array.from({ length: PAGE_SIZE_MAX }, () => PAUL_ID);

    expect(
      BookCharactersQuerySchema.safeParse({ characterIds: largest, pageSize: PAGE_SIZE_MAX })
        .success,
    ).toBe(true);
    expect(
      BookCharactersQuerySchema.safeParse({ characterIds: [...largest, PAUL_ID] }).success,
    ).toBe(false);
  });

  it("rejects a malformed id", () => {
    expect(BookCharactersQuerySchema.safeParse({ characterIds: "paul" }).success).toBe(false);
  });
});

describe("CharactersRepository roster filter", () => {
  it("adds the selection to the ownership filter and counts with the same where", async () => {
    const { count, findMany, repository } = buildRepository();
    const filter = rosterFilter({ characterIds: [PAUL_ID] });
    const where = {
      bookId: BOOK_ID,
      character: { deletedAt: null, isFavorite: true, userId: USER_ID },
      characterId: { in: [PAUL_ID] },
    };

    await repository.listRoster({ ...filter, skip: 0, sort: "name", take: 20 });
    await repository.countRoster(filter);

    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(count).toHaveBeenCalledWith({ where });
  });

  it("keeps an empty selection as a filter that matches nothing", async () => {
    const { count, repository } = buildRepository();

    await repository.countRoster(rosterFilter({ characterIds: [] }));

    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({ characterId: { in: [] } }),
    });
  });

  it("leaves the roster unrestricted when no selection is given", async () => {
    const { count, repository } = buildRepository();

    await repository.countRoster(rosterFilter());

    expect(count).toHaveBeenCalledWith({
      where: expect.not.objectContaining({ characterId: expect.anything() }),
    });
  });

  it("escapes the wildcards of a search term", async () => {
    const { count, repository } = buildRepository();

    await repository.countRoster(rosterFilter({ search: "50%_a" }));

    expect(count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        OR: expect.arrayContaining([
          { character: { name: { contains: "50\\%\\_a", mode: "insensitive" } } },
        ]),
      }),
    });
  });
});
