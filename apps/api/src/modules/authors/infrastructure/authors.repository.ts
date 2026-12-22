import type { Nullable } from "@app/shared";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { AuthorModel } from "../../../generated/prisma/models.js";

import { escapeLikePattern } from "../../../core/database/like-pattern.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { runInClient } from "../../../core/database/run-in-client.js";
import { visibleToUser } from "../../../core/database/two-tier-visibility.js";

const RecentAuthorIdRowSchema = z.object({ authorId: z.string() });

const primaryNamesArgs = {
  include: { names: { where: { isPrimary: true } } },
} satisfies Prisma.AuthorDefaultArgs;

export type AuthorNameSeed = {
  isPrimary: boolean;
  locale: string;
  name: string;
  normalizedName: string;
};

export type AuthorWithPrimaryNames = Prisma.AuthorGetPayload<typeof primaryNamesArgs>;

export type CreateGlobalAuthorData = {
  bio: Nullable<string>;
  birthYear: Nullable<number>;
  countryCode: Nullable<string>;
  deathYear: Nullable<number>;
  name: string;
  normalizedName: string;
  openLibraryKey: string;
  photoUrl: Nullable<string>;
  searchText: string;
  wikidataId: Nullable<string>;
};

type AuthorLookupMatch = {
  normalizedName: string;
  openLibraryKey: Nullable<string>;
};

type FindExistingByLookupInput = {
  normalizedNames: string[];
  openLibraryKeys: string[];
  userId: string;
};

type RecentAuthorsInput = {
  limit: number;
  userId: string;
};

type SearchAuthorsInput = {
  query: string | undefined;
  skip: number;
  take: number;
  userId: string;
};

type UpsertCustomAuthorInput = {
  locale: string;
  name: string;
  normalizedName: string;
  userId: string;
};

type VisibleByIdsInput = {
  ids: string[];
  userId: string;
};

@Injectable()
export class AuthorsRepository {
  constructor(private readonly prisma: PrismaService) {}

  countVisible(userId: string, query: string | undefined): Promise<number> {
    return this.prisma.author.count({ where: buildVisibleWhere(userId, query) });
  }

  createGlobal(data: CreateGlobalAuthorData, names: AuthorNameSeed[]): Promise<AuthorModel> {
    return this.prisma.author.create({
      data: { ...data, names: { create: names }, userId: null },
    });
  }

  findBaseByIds(
    { ids, userId }: VisibleByIdsInput,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<{ id: string; name: string }[]> {
    return client.author.findMany({
      select: { id: true, name: true },
      where: { id: { in: ids }, ...visibleToUser(userId) },
    });
  }

  findByNormalized(
    userId: string,
    normalizedName: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<AuthorModel>> {
    return client.author.findFirst({
      where: { normalizedName, ...visibleToUser(userId) },
    });
  }

  findExistingByLookup({
    normalizedNames,
    openLibraryKeys,
    userId,
  }: FindExistingByLookupInput): Promise<AuthorLookupMatch[]> {
    const candidateMatches: Prisma.AuthorWhereInput[] = [
      { openLibraryKey: { in: openLibraryKeys } },
      { normalizedName: { in: normalizedNames } },
    ];

    return this.prisma.author.findMany({
      select: { normalizedName: true, openLibraryKey: true },
      where: { AND: [{ OR: candidateMatches }, visibleToUser(userId)] },
    });
  }

  findGlobalByNormalizedName(normalizedName: string): Promise<Nullable<AuthorModel>> {
    return this.prisma.author.findFirst({ where: { normalizedName, userId: null } });
  }

  findGlobalByOpenLibraryKey(openLibraryKey: string): Promise<Nullable<AuthorModel>> {
    return this.prisma.author.findFirst({ where: { openLibraryKey, userId: null } });
  }

  findGlobalByWikidataId(wikidataId: string): Promise<Nullable<AuthorModel>> {
    return this.prisma.author.findFirst({ where: { userId: null, wikidataId } });
  }

  findVisibleById(
    userId: string,
    id: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<AuthorModel>> {
    return client.author.findFirst({
      where: { id, ...visibleToUser(userId) },
    });
  }

  findVisibleByIdsWithNames({ ids, userId }: VisibleByIdsInput): Promise<AuthorWithPrimaryNames[]> {
    return this.prisma.author.findMany({
      where: { id: { in: ids }, ...visibleToUser(userId) },
      ...primaryNamesArgs,
    });
  }

  findVisibleByIdWithNames(userId: string, id: string): Promise<Nullable<AuthorWithPrimaryNames>> {
    return this.prisma.author.findFirst({
      where: { id, ...visibleToUser(userId) },
      ...primaryNamesArgs,
    });
  }

  async recentAuthorIds({ limit, userId }: RecentAuthorsInput): Promise<string[]> {
    const rows = await this.prisma.$queryRaw`
      SELECT book_author.author_id AS "authorId"
      FROM book_authors book_author
      JOIN books book ON book.id = book_author.book_id
      WHERE book.user_id = ${userId}::uuid
        AND book.deleted_at IS NULL
      GROUP BY book_author.author_id
      ORDER BY max(book.created_at) DESC
      LIMIT ${limit}
    `;
    return z
      .array(RecentAuthorIdRowSchema)
      .parse(rows)
      .map((row) => row.authorId);
  }

  searchVisible({
    query,
    skip,
    take,
    userId,
  }: SearchAuthorsInput): Promise<AuthorWithPrimaryNames[]> {
    return this.prisma.author.findMany({
      orderBy: [{ userId: { nulls: "last", sort: "desc" } }, { name: "asc" }],
      skip,
      take,
      where: buildVisibleWhere(userId, query),
      ...primaryNamesArgs,
    });
  }

  upsertByNormalized(
    { locale, name, normalizedName, userId }: UpsertCustomAuthorInput,
    client?: Prisma.TransactionClient,
  ): Promise<AuthorModel> {
    return runInClient({ client, prisma: this.prisma }, async (tx) => {
      const author = await tx.author.upsert({
        create: { name, normalizedName, searchText: normalizedName, userId },
        update: { normalizedName },
        where: { userId_normalizedName: { normalizedName, userId } },
      });
      await tx.authorName.upsert({
        create: { authorId: author.id, isPrimary: true, locale, name, normalizedName },
        update: { normalizedName },
        where: { authorId_locale_normalizedName: { authorId: author.id, locale, normalizedName } },
      });
      return author;
    });
  }
}

function buildVisibleWhere(userId: string, query: string | undefined): Prisma.AuthorWhereInput {
  const searchFilter: Prisma.AuthorWhereInput =
    query === undefined || query.length === 0
      ? {}
      : { searchText: { contains: escapeLikePattern(query), mode: "insensitive" } };

  return { ...searchFilter, ...visibleToUser(userId) };
}
