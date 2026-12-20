import { describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { TagModel } from "../../../generated/prisma/models.js";
import type { TagsRepository } from "../infrastructure/tags.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { Prisma as PrismaNamespace } from "../../../generated/prisma/client.js";
import { TagsService } from "./tags.service.js";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const TAG_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_TAG_ID = "33333333-3333-4333-8333-333333333333";

const FAKE_TX = {} as Prisma.TransactionClient;

function buildService(): {
  repository: {
    acquireCreateLock: ReturnType<typeof vi.fn>;
    countLinks: ReturnType<typeof vi.fn>;
    countOwned: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    deleteOwned: ReturnType<typeof vi.fn>;
    findByNormalized: ReturnType<typeof vi.fn>;
    findByNormalizedExcluding: ReturnType<typeof vi.fn>;
    findOwnedById: ReturnType<typeof vi.fn>;
    lockOwnedForDeletion: ReturnType<typeof vi.fn>;
    searchOwned: ReturnType<typeof vi.fn>;
    touchLastUsed: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    upsertByNormalized: ReturnType<typeof vi.fn>;
  };
  service: TagsService;
} {
  const repository = {
    acquireCreateLock: vi.fn().mockResolvedValue(undefined),
    countLinks: vi.fn().mockResolvedValue({ bookLinksCount: 2, characterLinksCount: 3 }),
    countOwned: vi.fn().mockResolvedValue(0),
    create: vi.fn(),
    deleteOwned: vi.fn().mockResolvedValue(0),
    findByNormalized: vi.fn().mockResolvedValue(null),
    findByNormalizedExcluding: vi.fn().mockResolvedValue(null),
    findOwnedById: vi.fn().mockResolvedValue(null),
    lockOwnedForDeletion: vi.fn().mockResolvedValue(true),
    searchOwned: vi.fn().mockResolvedValue([]),
    touchLastUsed: vi.fn().mockResolvedValue(undefined),
    update: vi.fn(),
    upsertByNormalized: vi.fn(),
  };

  const transactionRunner = {
    run: vi.fn((fn: (tx: Prisma.TransactionClient) => Promise<unknown>) => fn(FAKE_TX)),
  };

  const service = new TagsService(
    repository as unknown as TagsRepository,
    transactionRunner as unknown as TransactionRunner,
  );

  return { repository, service };
}

function tag(overrides: Partial<TagModel> = {}): TagModel {
  return {
    color: null,
    createdAt: new Date("2026-02-01T10:00:00.000Z"),
    description: null,
    id: TAG_ID,
    lastUsedAt: null,
    name: "dark academia",
    normalizedName: "dark academia",
    type: "custom",
    updatedAt: new Date("2026-02-02T11:00:00.000Z"),
    userId: USER_ID,
    ...overrides,
  };
}

function uniqueConstraintError(): PrismaNamespace.PrismaClientKnownRequestError {
  return new PrismaNamespace.PrismaClientKnownRequestError("Unique constraint failed", {
    clientVersion: "7.8.0",
    code: "P2002",
    meta: { target: ["user_id", "normalized_name"] },
  });
}

describe("TagsService.create", () => {
  it("creates a tag and returns the catalog view with the default type", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(null);
    repository.create.mockResolvedValue(tag({ type: "custom" }));

    const view = await service.create(USER_ID, { name: "Dark Academia", type: "custom" });

    expect(view).toMatchObject({
      color: null,
      description: null,
      id: TAG_ID,
      lastUsedAt: null,
      name: "dark academia",
      normalizedName: "dark academia",
      type: "custom",
    });
    expect(repository.acquireCreateLock).toHaveBeenCalledWith(USER_ID, FAKE_TX);
    expect(repository.create).toHaveBeenCalledWith(
      {
        color: null,
        description: null,
        name: "Dark Academia",
        normalizedName: "dark academia",
        type: "custom",
        userId: USER_ID,
      },
      FAKE_TX,
    );
  });

  it("persists color and description when provided", async () => {
    const { repository, service } = buildService();
    repository.create.mockResolvedValue(
      tag({ color: "terracotta", description: "moody university vibes", type: "atmosphere" }),
    );

    await service.create(USER_ID, {
      color: "terracotta",
      description: "moody university vibes",
      name: "dark academia",
      type: "atmosphere",
    });

    expect(repository.create).toHaveBeenCalledWith(
      {
        color: "terracotta",
        description: "moody university vibes",
        name: "dark academia",
        normalizedName: "dark academia",
        type: "atmosphere",
        userId: USER_ID,
      },
      FAKE_TX,
    );
  });

  it("throws ConflictError when a tag with the same normalized name exists", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(tag());

    await expect(
      service.create(USER_ID, { name: "Dark Academia", type: "custom" }),
    ).rejects.toThrow(ConflictError);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("maps a unique constraint race to ConflictError", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(null);
    repository.create.mockRejectedValue(uniqueConstraintError());

    await expect(
      service.create(USER_ID, { name: "Dark Academia", type: "custom" }),
    ).rejects.toThrow(ConflictError);
  });
});

describe("TagsService.update", () => {
  it("throws NotFoundError when the tag is missing or owned by another user", async () => {
    const { repository, service } = buildService();
    repository.findOwnedById.mockResolvedValue(null);

    await expect(service.update(USER_ID, TAG_ID, { name: "renamed" })).rejects.toThrow(
      NotFoundError,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("renames and checks duplicates excluding the current tag", async () => {
    const { repository, service } = buildService();
    repository.findOwnedById.mockResolvedValue(tag({ normalizedName: "dark academia" }));
    repository.findByNormalizedExcluding.mockResolvedValue(null);
    repository.update.mockResolvedValue(
      tag({ name: "cozy mystery", normalizedName: "cozy mystery" }),
    );

    await service.update(USER_ID, TAG_ID, { name: "Cozy Mystery" });

    expect(repository.findByNormalizedExcluding).toHaveBeenCalledWith(
      { excludeId: TAG_ID, normalizedName: "cozy mystery", userId: USER_ID },
      FAKE_TX,
    );
    expect(repository.update).toHaveBeenCalledWith(
      {
        data: { name: "Cozy Mystery", normalizedName: "cozy mystery" },
        id: TAG_ID,
        userId: USER_ID,
      },
      FAKE_TX,
    );
  });

  it("throws ConflictError when the renamed normalized name is taken by another tag", async () => {
    const { repository, service } = buildService();
    repository.findOwnedById.mockResolvedValue(tag({ normalizedName: "dark academia" }));
    repository.findByNormalizedExcluding.mockResolvedValue(tag({ id: OTHER_TAG_ID }));

    await expect(service.update(USER_ID, TAG_ID, { name: "Slow Burn" })).rejects.toThrow(
      ConflictError,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("skips the duplicate check when only the casing changes", async () => {
    const { repository, service } = buildService();
    repository.findOwnedById.mockResolvedValue(tag({ normalizedName: "dark academia" }));
    repository.update.mockResolvedValue(tag({ name: "Dark Academia" }));

    await service.update(USER_ID, TAG_ID, { name: "Dark Academia" });

    expect(repository.findByNormalizedExcluding).not.toHaveBeenCalled();
    expect(repository.update).toHaveBeenCalledWith(
      {
        data: { name: "Dark Academia", normalizedName: "dark academia" },
        id: TAG_ID,
        userId: USER_ID,
      },
      FAKE_TX,
    );
  });

  it("updates only the provided fields without touching the name", async () => {
    const { repository, service } = buildService();
    repository.findOwnedById.mockResolvedValue(tag());
    repository.update.mockResolvedValue(tag({ type: "trope" }));

    await service.update(USER_ID, TAG_ID, { type: "trope" });

    expect(repository.findByNormalizedExcluding).not.toHaveBeenCalled();
    expect(repository.update).toHaveBeenCalledWith(
      { data: { type: "trope" }, id: TAG_ID, userId: USER_ID },
      FAKE_TX,
    );
  });

  it("clears color and description when they are set to null", async () => {
    const { repository, service } = buildService();
    repository.findOwnedById.mockResolvedValue(tag({ color: "terracotta", description: "old" }));
    repository.update.mockResolvedValue(tag({ color: null, description: null }));

    await service.update(USER_ID, TAG_ID, { color: null, description: null });

    expect(repository.update).toHaveBeenCalledWith(
      { data: { color: null, description: null }, id: TAG_ID, userId: USER_ID },
      FAKE_TX,
    );
  });
});

describe("TagsService.resolveOrCreateMany", () => {
  it("reuses an existing tag without creating a new one", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(tag({ id: TAG_ID }));

    const ids = await service.resolveOrCreateMany(USER_ID, ["dark academia"]);

    expect(ids).toEqual([TAG_ID]);
    expect(repository.upsertByNormalized).not.toHaveBeenCalled();
  });

  it("upserts a new tag when no match exists", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(null);
    repository.upsertByNormalized.mockResolvedValue(tag({ id: TAG_ID }));

    const ids = await service.resolveOrCreateMany(USER_ID, ["dark academia"]);

    expect(ids).toEqual([TAG_ID]);
    expect(repository.upsertByNormalized).toHaveBeenCalledWith(
      { name: "dark academia", normalizedName: "dark academia", userId: USER_ID },
      undefined,
    );
  });

  it("dedups the input by normalized name so a repeated tag counts once", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(null);
    repository.upsertByNormalized.mockResolvedValue(tag({ id: TAG_ID }));

    const ids = await service.resolveOrCreateMany(USER_ID, ["Dark Academia", "  dark   academia "]);

    expect(ids).toEqual([TAG_ID]);
    expect(repository.upsertByNormalized).toHaveBeenCalledTimes(1);
    expect(repository.upsertByNormalized).toHaveBeenCalledWith(
      { name: "Dark Academia", normalizedName: "dark academia", userId: USER_ID },
      undefined,
    );
  });

  it("resolves each distinct tag to its own id", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(null);
    repository.upsertByNormalized
      .mockResolvedValueOnce(tag({ id: TAG_ID, name: "dark academia" }))
      .mockResolvedValueOnce(
        tag({ id: OTHER_TAG_ID, name: "slow burn", normalizedName: "slow burn" }),
      );

    const ids = await service.resolveOrCreateMany(USER_ID, ["dark academia", "slow burn"]);

    expect(ids).toEqual([TAG_ID, OTHER_TAG_ID]);
  });

  it("stamps lastUsedAt on every resolved tag when a book is saved", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(null);
    repository.upsertByNormalized
      .mockResolvedValueOnce(tag({ id: TAG_ID }))
      .mockResolvedValueOnce(tag({ id: OTHER_TAG_ID, normalizedName: "slow burn" }));

    await service.resolveOrCreateMany(USER_ID, ["dark academia", "slow burn"], FAKE_TX);

    expect(repository.touchLastUsed).toHaveBeenCalledWith(
      { tagIds: [TAG_ID, OTHER_TAG_ID], usedAt: expect.any(Date), userId: USER_ID },
      FAKE_TX,
    );
  });

  it("propagates errors raised by the upsert", async () => {
    const { repository, service } = buildService();
    repository.findByNormalized.mockResolvedValue(null);
    repository.upsertByNormalized.mockRejectedValue(new Error("connection lost"));

    await expect(service.resolveOrCreateMany(USER_ID, ["dark academia"])).rejects.toThrow(
      "connection lost",
    );
  });

  it("returns an empty array for no tags", async () => {
    const { repository, service } = buildService();

    const ids = await service.resolveOrCreateMany(USER_ID, []);

    expect(ids).toEqual([]);
    expect(repository.upsertByNormalized).not.toHaveBeenCalled();
  });
});

describe("TagsService.search", () => {
  it("maps the page to a Paginator of TagView with the search term and coordinates", async () => {
    const { repository, service } = buildService();
    repository.searchOwned.mockResolvedValue([tag({ id: TAG_ID, name: "dark academia" })]);
    repository.countOwned.mockResolvedValue(1);

    const page = await service.search(USER_ID, {
      pageNumber: 1,
      pageSize: 10,
      search: "dark",
    });

    expect(page).toEqual({
      items: [{ color: "parchment", id: TAG_ID, name: "dark academia" }],
      page: 1,
      pagesCount: 1,
      pageSize: 10,
      totalCount: 1,
    });
    expect(repository.searchOwned).toHaveBeenCalledWith({
      query: "dark",
      skip: 0,
      take: 10,
      userId: USER_ID,
    });
    expect(repository.countOwned).toHaveBeenCalledWith({ query: "dark", userId: USER_ID });
  });
});

describe("TagsService.deleteWithConsent", () => {
  async function previewImpact(service: TagsService): Promise<string> {
    const preview = await service.deletionPreview({ tagId: TAG_ID, userId: USER_ID });
    return preview.expectedImpact;
  }

  function buildServiceWithOwnedTag(): ReturnType<typeof buildService> {
    const built = buildService();
    built.repository.findOwnedById.mockResolvedValue(tag());
    built.repository.deleteOwned.mockResolvedValue(1);
    return built;
  }

  it("deletes the tag inside the transaction when the impact still matches the preview", async () => {
    const { repository, service } = buildServiceWithOwnedTag();
    const expectedImpact = await previewImpact(service);

    await service.deleteWithConsent({ expectedImpact, tagId: TAG_ID, userId: USER_ID });

    expect(repository.deleteOwned).toHaveBeenCalledWith(USER_ID, TAG_ID, FAKE_TX);
  });

  it("locks the tag before counting its links", async () => {
    const { repository, service } = buildServiceWithOwnedTag();
    const expectedImpact = await previewImpact(service);
    repository.countLinks.mockClear();

    await service.deleteWithConsent({ expectedImpact, tagId: TAG_ID, userId: USER_ID });

    expect(repository.lockOwnedForDeletion).toHaveBeenCalledWith(
      { tagId: TAG_ID, userId: USER_ID },
      FAKE_TX,
    );
    expect(repository.lockOwnedForDeletion.mock.invocationCallOrder[0]).toBeLessThan(
      repository.countLinks.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("rejects with tag_impact_changed and the fresh preview when a book link was added", async () => {
    const { repository, service } = buildServiceWithOwnedTag();
    const expectedImpact = await previewImpact(service);
    repository.countLinks.mockResolvedValue({ bookLinksCount: 3, characterLinksCount: 3 });

    const rejection = service.deleteWithConsent({ expectedImpact, tagId: TAG_ID, userId: USER_ID });

    await expect(rejection).rejects.toBeInstanceOf(ConflictError);
    await expect(rejection).rejects.toMatchObject({
      code: "tag_impact_changed",
      details: {
        preview: {
          bookLinksCount: 3,
          characterLinksCount: 3,
          expectedImpact: expect.not.stringMatching(`^${expectedImpact}$`),
        },
      },
    });
  });

  it("does not delete when the impact changed", async () => {
    const { repository, service } = buildServiceWithOwnedTag();
    const expectedImpact = await previewImpact(service);
    repository.countLinks.mockResolvedValue({ bookLinksCount: 2, characterLinksCount: 4 });

    await expect(
      service.deleteWithConsent({ expectedImpact, tagId: TAG_ID, userId: USER_ID }),
    ).rejects.toThrow(ConflictError);
    expect(repository.deleteOwned).not.toHaveBeenCalled();
  });

  it("throws NotFoundError without counting when the tag cannot be locked", async () => {
    const { repository, service } = buildServiceWithOwnedTag();
    const expectedImpact = await previewImpact(service);
    repository.countLinks.mockClear();
    repository.lockOwnedForDeletion.mockResolvedValue(false);

    await expect(
      service.deleteWithConsent({ expectedImpact, tagId: TAG_ID, userId: USER_ID }),
    ).rejects.toThrow(NotFoundError);
    expect(repository.countLinks).not.toHaveBeenCalled();
    expect(repository.deleteOwned).not.toHaveBeenCalled();
  });

  it("rejects a linked tag without expectedImpact with tag_impact_changed and the current preview", async () => {
    const { service } = buildServiceWithOwnedTag();
    const currentImpact = await previewImpact(service);

    const rejection = service.deleteWithConsent({ tagId: TAG_ID, userId: USER_ID });

    await expect(rejection).rejects.toBeInstanceOf(ConflictError);
    await expect(rejection).rejects.toMatchObject({
      code: "tag_impact_changed",
      details: {
        preview: { bookLinksCount: 2, characterLinksCount: 3, expectedImpact: currentImpact },
      },
    });
  });

  it("does not delete a linked tag when no expectedImpact is sent", async () => {
    const { repository, service } = buildServiceWithOwnedTag();
    repository.countLinks.mockResolvedValue({ bookLinksCount: 0, characterLinksCount: 1 });

    await expect(service.deleteWithConsent({ tagId: TAG_ID, userId: USER_ID })).rejects.toThrow(
      ConflictError,
    );
    expect(repository.deleteOwned).not.toHaveBeenCalled();
  });

  it("deletes an unused tag inside the transaction after locking it when no expectedImpact is sent", async () => {
    const { repository, service } = buildServiceWithOwnedTag();
    repository.countLinks.mockResolvedValue({ bookLinksCount: 0, characterLinksCount: 0 });

    await service.deleteWithConsent({ tagId: TAG_ID, userId: USER_ID });

    expect(repository.lockOwnedForDeletion).toHaveBeenCalledWith(
      { tagId: TAG_ID, userId: USER_ID },
      FAKE_TX,
    );
    expect(repository.deleteOwned).toHaveBeenCalledWith(USER_ID, TAG_ID, FAKE_TX);
  });
});
