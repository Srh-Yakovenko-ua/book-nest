import type { Nullable } from "@app/shared";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { BookStoreLinkModel } from "../../../generated/prisma/models.js";

import { acquireAdvisoryLock, ADVISORY_LOCK_CLASS } from "../../../core/database/advisory-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";

export type DeletedStoreLink = { generation: number; link: BookStoreLinkModel };

export type StoreLinkUpdateData = Partial<StoreLinkWriteData>;

export type StoreLinkWriteData = {
  currency: Nullable<string>;
  price: Nullable<number>;
  storeName: string;
  url: string;
};

type AcquireLockArgs = { bookId: string; client: Prisma.TransactionClient };

type BookScopeArgs = { bookId: string; client: Prisma.TransactionClient; userId: string };

type CountByBookArgs = WithClient & { bookId: string; userId: string };

type CreateArgs = BookScopeArgs & { data: StoreLinkWriteData };

type DeleteInBookArgs = BookScopeArgs & { id: string };

type FindByBookAndUrlArgs = WithClient & { bookId: string; url: string };

type FindOwnedByIdArgs = WithClient & { id: string; userId: string };

type ListByBookArgs = WithClient & { bookId: string; userId: string };

type UpdateArgs = {
  client: Prisma.TransactionClient;
  data: StoreLinkUpdateData;
  id: string;
  userId: string;
};

type WithClient = { client?: Prisma.TransactionClient };

const StoreLinksGenerationRowSchema = z.object({ generation: z.number().int().nonnegative() });

@Injectable()
export class BookStoreLinkRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireBookStoreLinkLock({ bookId, client }: AcquireLockArgs): Promise<void> {
    await acquireAdvisoryLock({ classId: ADVISORY_LOCK_CLASS.storeLinks, key: bookId }, client);
  }

  countByBook({ bookId, client, userId }: CountByBookArgs): Promise<number> {
    const db = client ?? this.prisma;
    return db.bookStoreLink.count({ where: { bookId, userId } });
  }

  async create({ bookId, client, data, userId }: CreateArgs): Promise<BookStoreLinkModel> {
    const created = await client.bookStoreLink.create({ data: { ...data, bookId, userId } });
    await this.bumpStoreLinksGeneration({ bookId, client, userId });
    return created;
  }

  async deleteInBook({
    bookId,
    client,
    id,
    userId,
  }: DeleteInBookArgs): Promise<Nullable<DeletedStoreLink>> {
    const link = await client.bookStoreLink.findFirst({ where: { bookId, id, userId } });
    if (link === null) {
      return null;
    }
    const removed = await client.bookStoreLink.deleteMany({ where: { bookId, id, userId } });
    if (removed.count === 0) {
      return null;
    }
    const generation = await this.bumpStoreLinksGeneration({ bookId, client, userId });
    return generation === null ? null : { generation, link };
  }

  findByBookAndUrl({
    bookId,
    client,
    url,
  }: FindByBookAndUrlArgs): Promise<Nullable<BookStoreLinkModel>> {
    const db = client ?? this.prisma;
    return db.bookStoreLink.findUnique({ where: { bookId_url: { bookId, url } } });
  }

  findOwnedById({ client, id, userId }: FindOwnedByIdArgs): Promise<Nullable<BookStoreLinkModel>> {
    const db = client ?? this.prisma;
    return db.bookStoreLink.findFirst({ where: { id, userId } });
  }

  async findStoreLinksGeneration({
    bookId,
    client,
    userId,
  }: BookScopeArgs): Promise<Nullable<number>> {
    const book = await client.book.findFirst({
      select: { storeLinksGeneration: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
    return book?.storeLinksGeneration ?? null;
  }

  listByBook({ bookId, client, userId }: ListByBookArgs): Promise<BookStoreLinkModel[]> {
    const db = client ?? this.prisma;
    return db.bookStoreLink.findMany({
      orderBy: { createdAt: "asc" },
      where: { bookId, userId },
    });
  }

  async update({ client, data, id, userId }: UpdateArgs): Promise<BookStoreLinkModel> {
    const updated = await client.bookStoreLink.update({ data, where: { id, userId } });
    await this.bumpStoreLinksGeneration({ bookId: updated.bookId, client, userId });
    return updated;
  }

  private async bumpStoreLinksGeneration({
    bookId,
    client,
    userId,
  }: BookScopeArgs): Promise<Nullable<number>> {
    const rows = await client.$queryRaw`
      UPDATE books
      SET store_links_generation = store_links_generation + 1
      WHERE id = ${bookId}::uuid AND user_id = ${userId}::uuid
      RETURNING store_links_generation AS "generation"
    `;
    const [row] = z.array(StoreLinksGenerationRowSchema).parse(rows);
    return row?.generation ?? null;
  }
}
