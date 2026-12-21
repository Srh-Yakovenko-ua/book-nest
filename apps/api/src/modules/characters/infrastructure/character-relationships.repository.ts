import type { Nullable, RelationshipDuplicateCandidate, RelationshipType } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { CharacterRelationshipModel } from "../../../generated/prisma/models.js";
import type {
  UpdateBookStateData,
  UpdateRelationshipData,
} from "../domain/character-relationship-write.js";

import { assertNever } from "../../../core/assert-never.js";
import { acquireAdvisoryLock, ADVISORY_LOCK_CLASS } from "../../../core/database/advisory-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";

const detailsInclude = {
  bookStates: { orderBy: [{ createdAt: "asc" }] },
  sourceCharacter: { select: { name: true } },
  targetCharacter: { select: { name: true } },
} satisfies Prisma.CharacterRelationshipInclude;

const impactRelationshipSelect = {
  bookStates: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CharacterRelationshipSelect;

const readerParticipantSelect = {
  avatarMedia: true,
  gender: true,
  id: true,
  name: true,
} satisfies Prisma.CharacterSelect;

const readerDetailsInclude = {
  bookStates: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  sourceCharacter: { select: readerParticipantSelect },
  targetCharacter: { select: readerParticipantSelect },
} satisfies Prisma.CharacterRelationshipInclude;

export const ACTIVE_PARTICIPANTS_SCOPE = {
  sourceCharacter: { deletedAt: null },
  targetCharacter: { deletedAt: null },
} satisfies Prisma.CharacterRelationshipWhereInput;

export type CreateBookStateData = UpdateBookStateData & {
  bookId: string;
  relationshipId: string;
};

export type CreateRelationshipData = {
  category: string;
  customType: Nullable<string>;
  directionality: string;
  isCanonical: boolean;
  sourceCharacterId: string;
  sourceLabel: Nullable<string>;
  targetCharacterId: string;
  targetLabel: Nullable<string>;
  type: string;
  userId: string;
};

export type ImpactRelationshipRow = Prisma.CharacterRelationshipGetPayload<{
  select: typeof impactRelationshipSelect;
}>;

export type OwnedRelationshipAnchor =
  | { bookId: string; kind: "book" }
  | {
      characterId: string;
      kind: "character";
      otherCharacterId: Nullable<string>;
      types: Nullable<RelationshipType[]>;
    };

export type OwnedRelationshipsPage = {
  rows: RelationshipDetailsRow[];
  totalCount: number;
};

export type ReaderRelationshipDetailsRow = Prisma.CharacterRelationshipGetPayload<{
  include: typeof readerDetailsInclude;
}>;

export type RelationshipDetailsRow = Prisma.CharacterRelationshipGetPayload<{
  include: typeof detailsInclude;
}>;

export type RelationshipLineageEdge = {
  sourceCharacterId: string;
  targetCharacterId: string;
  type: string;
};

export type RelationshipPairRuleRow = {
  bookStates: { isTypeSpoiler: boolean }[];
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: string;
};

@Injectable()
export class CharacterRelationshipsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireBookStateLock(
    { bookId, relationshipId }: { bookId: string; relationshipId: string },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await acquireAdvisoryLock(
      {
        classId: ADVISORY_LOCK_CLASS.characterRelationships,
        key: `crbs:${relationshipId}:${bookId}`,
      },
      client,
    );
  }

  async acquireRelationshipLock(
    { key }: { key: string },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await acquireAdvisoryLock({ classId: ADVISORY_LOCK_CLASS.characterRelationships, key }, client);
  }

  async countBookStates(
    { relationshipId }: { relationshipId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.characterRelationshipBookState.count({ where: { relationshipId } });
  }

  async createBookState(
    data: CreateBookStateData,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.characterRelationshipBookState.create({ data });
  }

  async createBookStates(
    rows: CreateBookStateData[],
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    await client.characterRelationshipBookState.createMany({ data: rows });
  }

  createRelationship(
    data: CreateRelationshipData,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<CharacterRelationshipModel> {
    return client.characterRelationship.create({ data });
  }

  async deleteBookState(
    { bookId, relationshipId }: { bookId: string; relationshipId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.characterRelationshipBookState.deleteMany({
      where: { bookId, relationshipId },
    });
    return result.count;
  }

  async deleteOwnedRelationship(
    { relationshipId, userId }: { relationshipId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.characterRelationship.deleteMany({
      where: { id: relationshipId, userId },
    });
    return result.count;
  }

  findDuplicateCandidates(
    {
      firstCharacterId,
      secondCharacterId,
      types,
      userId,
    }: {
      firstCharacterId: string;
      secondCharacterId: string;
      types: RelationshipType[];
      userId: string;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<RelationshipDuplicateCandidate[]> {
    return client.characterRelationship.findMany({
      select: {
        customType: true,
        directionality: true,
        id: true,
        sourceCharacterId: true,
        targetCharacterId: true,
        type: true,
      },
      where: {
        OR: [
          { sourceCharacterId: firstCharacterId, targetCharacterId: secondCharacterId },
          { sourceCharacterId: secondCharacterId, targetCharacterId: firstCharacterId },
        ],
        type: { in: types },
        userId,
      },
    });
  }

  findImpactRelationships(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ImpactRelationshipRow[]> {
    return client.characterRelationship.findMany({
      select: impactRelationshipSelect,
      where: {
        ...ACTIVE_PARTICIPANTS_SCOPE,
        OR: [{ sourceCharacterId: characterId }, { targetCharacterId: characterId }],
        userId,
      },
    });
  }

  findLineageEdges(
    {
      excludeRelationshipId,
      types,
      userId,
    }: { excludeRelationshipId?: string; types: RelationshipType[]; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<RelationshipLineageEdge[]> {
    return client.characterRelationship.findMany({
      select: { sourceCharacterId: true, targetCharacterId: true, type: true },
      where: {
        id: excludeRelationshipId === undefined ? undefined : { not: excludeRelationshipId },
        type: { in: types },
        userId,
      },
    });
  }

  findOwnedReaderRelationship(
    { relationshipId, userId }: { relationshipId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<ReaderRelationshipDetailsRow>> {
    return client.characterRelationship.findFirst({
      include: readerDetailsInclude,
      where: { ...ACTIVE_PARTICIPANTS_SCOPE, id: relationshipId, userId },
    });
  }

  findOwnedRelationshipBare(
    { relationshipId, userId }: { relationshipId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<CharacterRelationshipModel>> {
    return client.characterRelationship.findFirst({ where: { id: relationshipId, userId } });
  }

  findOwnedRelationshipDetails(
    { relationshipId, userId }: { relationshipId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<RelationshipDetailsRow>> {
    return client.characterRelationship.findFirst({
      include: detailsInclude,
      where: { id: relationshipId, userId },
    });
  }

  findPairRelationships(
    {
      excludeRelationshipId,
      firstCharacterId,
      secondCharacterId,
      userId,
    }: {
      excludeRelationshipId?: string;
      firstCharacterId: string;
      secondCharacterId: string;
      userId: string;
    },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<RelationshipPairRuleRow[]> {
    return client.characterRelationship.findMany({
      select: {
        bookStates: { select: { isTypeSpoiler: true } },
        id: true,
        sourceCharacterId: true,
        targetCharacterId: true,
        type: true,
      },
      where: {
        id: excludeRelationshipId === undefined ? undefined : { not: excludeRelationshipId },
        OR: [
          { sourceCharacterId: firstCharacterId, targetCharacterId: secondCharacterId },
          { sourceCharacterId: secondCharacterId, targetCharacterId: firstCharacterId },
        ],
        userId,
      },
    });
  }

  async listOwnedRelationships({
    anchor,
    skip,
    take,
    userId,
  }: {
    anchor: OwnedRelationshipAnchor;
    skip: number;
    take: number;
    userId: string;
  }): Promise<OwnedRelationshipsPage> {
    const where: Prisma.CharacterRelationshipWhereInput = {
      ...ACTIVE_PARTICIPANTS_SCOPE,
      ...ownedAnchorWhere(anchor),
      userId,
    };
    const [rows, totalCount] = await Promise.all([
      this.prisma.characterRelationship.findMany({
        include: detailsInclude,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip,
        take,
        where,
      }),
      this.prisma.characterRelationship.count({ where }),
    ]);
    return { rows, totalCount };
  }

  listRelationshipsInBooks(
    {
      bookIds,
      participantId,
      userId,
    }: { bookIds: string[]; participantId?: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<RelationshipDetailsRow[]> {
    if (bookIds.length === 0) {
      return Promise.resolve([]);
    }
    return client.characterRelationship.findMany({
      include: {
        bookStates: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          where: { bookId: { in: bookIds } },
        },
        sourceCharacter: { select: { name: true } },
        targetCharacter: { select: { name: true } },
      },
      orderBy: [{ createdAt: "asc" }],
      where: {
        ...ACTIVE_PARTICIPANTS_SCOPE,
        bookStates: { some: { bookId: { in: bookIds } } },
        OR:
          participantId === undefined
            ? undefined
            : [{ sourceCharacterId: participantId }, { targetCharacterId: participantId }],
        userId,
      },
    });
  }

  async updateBookState(
    {
      bookId,
      data,
      relationshipId,
    }: { bookId: string; data: UpdateBookStateData; relationshipId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.characterRelationshipBookState.updateMany({
      data,
      where: { bookId, relationshipId },
    });
    return result.count;
  }

  updateRelationship(
    {
      data,
      relationshipId,
      userId,
    }: { data: UpdateRelationshipData; relationshipId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Prisma.BatchPayload> {
    return client.characterRelationship.updateMany({
      data,
      where: { id: relationshipId, userId },
    });
  }
}

function incidentEndpoints({
  characterId,
  otherCharacterId,
}: {
  characterId: string;
  otherCharacterId: Nullable<string>;
}): Prisma.CharacterRelationshipWhereInput[] {
  if (otherCharacterId === null) {
    return [{ sourceCharacterId: characterId }, { targetCharacterId: characterId }];
  }
  return [
    { sourceCharacterId: characterId, targetCharacterId: otherCharacterId },
    { sourceCharacterId: otherCharacterId, targetCharacterId: characterId },
  ];
}

function ownedAnchorWhere(anchor: OwnedRelationshipAnchor): Prisma.CharacterRelationshipWhereInput {
  switch (anchor.kind) {
    case "book":
      return { bookStates: { some: { bookId: anchor.bookId } } };
    case "character":
      return {
        OR: incidentEndpoints(anchor),
        type: anchor.types === null ? undefined : { in: anchor.types },
      };
    default:
      return assertNever(anchor);
  }
}
