import type {
  CreateTagInput,
  Nullable,
  Paginator,
  TagCatalogView,
  TagDeletionPreviewView,
  TagsSearchQuery,
  TagType,
  TagView,
  UpdateTagInput,
} from "@app/shared";

import { normalizeName, TAG_ERROR_CODES, toTagView } from "@app/shared";
import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { TagModel } from "../../../generated/prisma/models.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { ConflictError, NotFoundError } from "../../../core/exceptions/errors.js";
import { fingerprintImpact } from "../../../core/impact-fingerprint.js";
import { buildPaginator, pageSlice } from "../../../core/paginator.js";
import { rethrowUniqueConstraintAs } from "../../../core/prisma-errors.js";
import { toTagCatalogView } from "../domain/tag.mapper.js";
import { TagsRepository } from "../infrastructure/tags.repository.js";

type TagUpdateData = {
  color?: Nullable<string>;
  description?: Nullable<string>;
  name?: string;
  normalizedName?: string;
  type?: TagType;
};

const TAG_ALREADY_EXISTS_MESSAGE = "A tag with this name already exists";

@Injectable()
export class TagsService {
  constructor(
    private readonly tagsRepository: TagsRepository,
    private readonly transactionRunner: TransactionRunner,
  ) {}

  async assertAllOwned(
    { tagIds, userId }: { tagIds: string[]; userId: string },
    client?: Prisma.TransactionClient,
  ): Promise<void> {
    const uniqueIds = [...new Set(tagIds)];
    if (uniqueIds.length === 0) {
      return;
    }
    const ownedCount = await this.tagsRepository.countOwnedByIds(
      { ids: uniqueIds, userId },
      client,
    );
    if (ownedCount !== uniqueIds.length) {
      throw new NotFoundError("Tag not found");
    }
  }

  async create(userId: string, input: CreateTagInput): Promise<TagCatalogView> {
    const normalizedName = normalizeName(input.name);
    try {
      const created = await this.transactionRunner.run(async (tx) => {
        await this.tagsRepository.acquireCreateLock(userId, tx);
        const existing = await this.tagsRepository.findByNormalized(userId, normalizedName, tx);
        if (existing !== null) {
          throw new ConflictError(TAG_ALREADY_EXISTS_MESSAGE);
        }
        return this.tagsRepository.create(
          {
            color: input.color ?? null,
            description: input.description ?? null,
            name: input.name,
            normalizedName,
            type: input.type,
            userId,
          },
          tx,
        );
      });
      return toTagCatalogView(created);
    } catch (error) {
      rethrowUniqueConstraintAs({
        error,
        toError: () => new ConflictError(TAG_ALREADY_EXISTS_MESSAGE),
      });
    }
  }

  async delete(userId: string, tagId: string): Promise<void> {
    const deletedCount = await this.tagsRepository.deleteOwned(userId, tagId);
    if (deletedCount === 0) {
      throw new NotFoundError("Tag not found");
    }
  }

  async deleteWithConsent({
    expectedImpact,
    tagId,
    userId,
  }: {
    expectedImpact?: string;
    tagId: string;
    userId: string;
  }): Promise<void> {
    if (expectedImpact === undefined) {
      await this.delete(userId, tagId);
      return;
    }
    await this.transactionRunner.run(async (tx) => {
      const locked = await this.tagsRepository.lockOwnedForDeletion({ tagId, userId }, tx);
      if (!locked) {
        throw new NotFoundError("Tag not found");
      }
      const preview = await this.assessDeletion({ tagId, userId }, tx);
      if (preview.expectedImpact !== expectedImpact) {
        throw new ConflictError("The tag deletion impact changed", {
          code: TAG_ERROR_CODES.impactChanged,
          details: { preview },
        });
      }
      await this.tagsRepository.deleteOwned(userId, tagId, tx);
    });
  }

  async deletionPreview({
    tagId,
    userId,
  }: {
    tagId: string;
    userId: string;
  }): Promise<TagDeletionPreviewView> {
    const tag = await this.tagsRepository.findOwnedById(userId, tagId);
    if (tag === null) {
      throw new NotFoundError("Tag not found");
    }
    return this.assessDeletion({ tagId: tag.id, userId });
  }

  async resolveOrCreateMany(
    userId: string,
    names: string[],
    client?: Prisma.TransactionClient,
  ): Promise<string[]> {
    const uniqueNames = new Map<string, string>();
    for (const name of names) {
      const normalizedName = normalizeName(name);
      if (!uniqueNames.has(normalizedName)) {
        uniqueNames.set(normalizedName, name);
      }
    }

    const tagIds: string[] = [];
    for (const [normalizedName, name] of uniqueNames) {
      tagIds.push(await this.resolveOrCreate(userId, name, normalizedName, client));
    }

    await this.tagsRepository.touchLastUsed({ tagIds, usedAt: new Date(), userId }, client);

    return tagIds;
  }

  async search(userId: string, query: TagsSearchQuery): Promise<Paginator<TagView>> {
    const { ids, pageNumber, pageSize, search } = query;

    const [tags, totalCount] = await Promise.all([
      this.tagsRepository.searchOwned({
        ids,
        query: search,
        userId,
        ...pageSlice({ pageNumber, pageSize }),
      }),
      this.tagsRepository.countOwned({ ids, query: search, userId }),
    ]);

    return buildPaginator({
      items: tags.map(toTagView),
      pageNumber,
      pageSize,
      totalCount,
    });
  }

  async update(userId: string, tagId: string, input: UpdateTagInput): Promise<TagCatalogView> {
    try {
      const updated = await this.transactionRunner.run(async (tx) => {
        await this.tagsRepository.acquireCreateLock(userId, tx);
        const current = await this.tagsRepository.findOwnedById(userId, tagId, tx);
        if (current === null) {
          throw new NotFoundError("Tag not found");
        }
        const data = await this.buildUpdateData({ current, input, tx, userId });
        return this.tagsRepository.update({ data, id: tagId, userId }, tx);
      });
      return toTagCatalogView(updated);
    } catch (error) {
      rethrowUniqueConstraintAs({
        error,
        toError: () => new ConflictError(TAG_ALREADY_EXISTS_MESSAGE),
      });
    }
  }

  private async assessDeletion(
    { tagId, userId }: { tagId: string; userId: string },
    client?: Prisma.TransactionClient,
  ): Promise<TagDeletionPreviewView> {
    const links = await this.tagsRepository.countLinks({ tagId, userId }, client);
    return { ...links, expectedImpact: fingerprintImpact(links) };
  }

  private async buildUpdateData({
    current,
    input,
    tx,
    userId,
  }: {
    current: TagModel;
    input: UpdateTagInput;
    tx: Prisma.TransactionClient;
    userId: string;
  }): Promise<TagUpdateData> {
    const data: TagUpdateData = {};

    if (input.name !== undefined) {
      const normalizedName = normalizeName(input.name);
      if (normalizedName !== current.normalizedName) {
        const conflict = await this.tagsRepository.findByNormalizedExcluding(
          { excludeId: current.id, normalizedName, userId },
          tx,
        );
        if (conflict !== null) {
          throw new ConflictError(TAG_ALREADY_EXISTS_MESSAGE);
        }
      }
      data.name = input.name;
      data.normalizedName = normalizedName;
    }

    if (input.type !== undefined) {
      data.type = input.type;
    }
    if (input.color !== undefined) {
      data.color = input.color;
    }
    if (input.description !== undefined) {
      data.description = input.description;
    }

    return data;
  }

  private async resolveOrCreate(
    userId: string,
    name: string,
    normalizedName: string,
    client?: Prisma.TransactionClient,
  ): Promise<string> {
    const existing = await this.tagsRepository.findByNormalized(userId, normalizedName, client);
    if (existing !== null) {
      return existing.id;
    }

    const created = await this.tagsRepository.upsertByNormalized(
      { name, normalizedName, userId },
      client,
    );
    return created.id;
  }
}
