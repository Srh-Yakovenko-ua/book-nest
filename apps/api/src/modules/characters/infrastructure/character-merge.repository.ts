import type { Nullable } from "@app/shared";

import { Injectable } from "@nestjs/common";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { FactReparent, SurvivorAppearance } from "../domain/character-merge.js";
import type {
  MergeRelationshipRow,
  RelationshipRepoint,
  RelationshipStateTransfer,
} from "../domain/character-relationship-merge.js";

import { acquireAdvisoryLock } from "../../../core/database/advisory-lock.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { characterMergeLockFor } from "./character-merge-lock.js";

const mergeRelationshipSelect = {
  bookStates: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      bookId: true,
      description: true,
      endedAudioSeconds: true,
      endedChapter: true,
      endedPage: true,
      hideRelationshipAsSpoiler: true,
      id: true,
      introducedAudioSeconds: true,
      introducedChapter: true,
      introducedPage: true,
      isDescriptionSpoiler: true,
      isTypeSpoiler: true,
      status: true,
    },
  },
  category: true,
  customType: true,
  directionality: true,
  id: true,
  isCanonical: true,
  sourceCharacterId: true,
  sourceLabel: true,
  targetCharacterId: true,
  targetLabel: true,
  type: true,
} satisfies Prisma.CharacterRelationshipSelect;

export type LoserAliasRow = {
  bookId: Nullable<string>;
  id: string;
  normalizedName: string;
  type: string;
};

export type LoserBookCharacterRow = {
  bookId: string;
  factCount: number;
  id: string;
  portraitMediaId: Nullable<string>;
  roleCount: number;
};

export type LoserFormRow = {
  id: string;
  normalizedName: string;
  portraitMediaId: Nullable<string>;
};

export type LoserMembershipRow = {
  bookId: Nullable<string>;
  groupId: string;
  id: string;
};

export type SurvivorAliasKey = {
  bookId: Nullable<string>;
  normalizedName: string;
  type: string;
};

export type SurvivorMembershipKey = {
  bookId: Nullable<string>;
  groupId: string;
};

@Injectable()
export class CharacterMergeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireMergeLock(
    { userId }: { userId: string },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await acquireAdvisoryLock(characterMergeLockFor(userId), client);
  }

  async countHiddenLoserRecords(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const [aliases, memberships, theories, appearances, relationshipStates, forms] =
      await Promise.all([
        client.characterAlias.count({ where: { characterId, isSpoiler: true } }),
        client.characterGroupMembership.count({ where: { characterId, isSpoiler: true } }),
        client.characterTheory.count({ where: { characterId, isSpoiler: true, userId } }),
        client.bookCharacter.count({
          where: {
            characterId,
            OR: [
              { appearanceNotesIsSpoiler: true },
              { descriptionIsSpoiler: true },
              { displayNameIsSpoiler: true },
              { isUnreliableNarratorSpoiler: true },
              { personalImpressionIsSpoiler: true },
              { portraitIsSpoiler: true },
              { speciesOverrideIsSpoiler: true },
              { statusIsSpoiler: true },
              { roles: { some: { isSpoiler: true } } },
            ],
          },
        }),
        client.characterRelationshipBookState.count({
          where: {
            OR: [
              { hideRelationshipAsSpoiler: true },
              { isDescriptionSpoiler: true },
              { isTypeSpoiler: true },
            ],
            relationship: {
              OR: [{ sourceCharacterId: characterId }, { targetCharacterId: characterId }],
              userId,
            },
          },
        }),
        client.characterForm.count({ where: { characterId, isSpoiler: true } }),
      ]);
    return aliases + memberships + theories + appearances + relationshipStates + forms;
  }

  async countLoserTheories(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.characterTheory.count({ where: { characterId, userId } });
  }

  async countRelationshipBookStates(
    { relationshipIds }: { relationshipIds: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    if (relationshipIds.length === 0) {
      return 0;
    }
    return client.characterRelationshipBookState.count({
      where: { relationshipId: { in: relationshipIds } },
    });
  }

  async deleteAliases(
    { ids }: { ids: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterAlias.deleteMany({ where: { id: { in: ids } } });
  }

  async deleteBookCharacters(
    { ids }: { ids: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.bookCharacter.deleteMany({ where: { id: { in: ids } } });
  }

  async deleteForms(
    { ids }: { ids: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterForm.deleteMany({ where: { id: { in: ids } } });
  }

  async deleteMemberships(
    { ids }: { ids: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterGroupMembership.deleteMany({ where: { id: { in: ids } } });
  }

  async deleteRelationshipBookStates(
    { ids }: { ids: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterRelationshipBookState.deleteMany({ where: { id: { in: ids } } });
  }

  async deleteRelationships(
    { ids }: { ids: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterRelationship.deleteMany({ where: { id: { in: ids } } });
  }

  async deleteTags(
    { loserId, tagIds }: { loserId: string; tagIds: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (tagIds.length === 0) {
      return;
    }
    await client.characterTag.deleteMany({
      where: { characterId: loserId, tagId: { in: tagIds } },
    });
  }

  async findLoserAliases(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<LoserAliasRow[]> {
    return client.characterAlias.findMany({
      orderBy: { createdAt: "asc" },
      select: { bookId: true, id: true, normalizedName: true, type: true },
      where: { characterId },
    });
  }

  async findLoserBookCharacters(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<LoserBookCharacterRow[]> {
    const rows = await client.bookCharacter.findMany({
      select: {
        _count: { select: { facts: true, roles: true } },
        bookId: true,
        id: true,
        portraitMediaId: true,
      },
      where: { characterId },
    });
    return rows.map((row) => ({
      bookId: row.bookId,
      factCount: row._count.facts,
      id: row.id,
      portraitMediaId: row.portraitMediaId,
      roleCount: row._count.roles,
    }));
  }

  findLoserForms(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<LoserFormRow[]> {
    return client.characterForm.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, normalizedName: true, portraitMediaId: true },
      where: { characterId },
    });
  }

  async findLoserMemberships(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<LoserMembershipRow[]> {
    return client.characterGroupMembership.findMany({
      orderBy: { createdAt: "asc" },
      select: { bookId: true, groupId: true, id: true },
      where: { characterId },
    });
  }

  async findLoserRelationships(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<MergeRelationshipRow[]> {
    return client.characterRelationship.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: mergeRelationshipSelect,
      where: {
        OR: [{ sourceCharacterId: characterId }, { targetCharacterId: characterId }],
        userId,
      },
    });
  }

  async findLoserTagIds(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<string[]> {
    const rows = await client.characterTag.findMany({
      select: { tagId: true },
      where: { characterId },
    });
    return rows.map((row) => row.tagId);
  }

  async findSurvivorAliasKeys(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<SurvivorAliasKey[]> {
    return client.characterAlias.findMany({
      select: { bookId: true, normalizedName: true, type: true },
      where: { characterId },
    });
  }

  async findSurvivorAppearances(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<SurvivorAppearance[]> {
    return client.bookCharacter.findMany({
      select: { bookId: true, id: true },
      where: { characterId },
    });
  }

  async findSurvivorFormKeys(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<string[]> {
    const rows = await client.characterForm.findMany({
      select: { normalizedName: true },
      where: { characterId },
    });
    return rows.map((row) => row.normalizedName);
  }

  async findSurvivorMembershipKeys(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<SurvivorMembershipKey[]> {
    return client.characterGroupMembership.findMany({
      select: { bookId: true, groupId: true },
      where: { characterId },
    });
  }

  async findSurvivorRelationships(
    { loserId, survivorId, userId }: { loserId: string; survivorId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<MergeRelationshipRow[]> {
    return client.characterRelationship.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: mergeRelationshipSelect,
      where: {
        AND: [
          { OR: [{ sourceCharacterId: survivorId }, { targetCharacterId: survivorId }] },
          { sourceCharacterId: { not: loserId } },
          { targetCharacterId: { not: loserId } },
        ],
        userId,
      },
    });
  }

  async findSurvivorTagIds(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<string[]> {
    const rows = await client.characterTag.findMany({
      select: { tagId: true },
      where: { characterId },
    });
    return rows.map((row) => row.tagId);
  }

  async hardDeleteCharacter(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.character.deleteMany({ where: { id: characterId, userId } });
    return result.count;
  }

  async reparentFacts(
    { fromBookCharacterId, toBookCharacterId }: FactReparent,
    client: Prisma.TransactionClient,
  ): Promise<number> {
    return client.$executeRaw`
      UPDATE character_facts
      SET book_character_id = ${toBookCharacterId}::uuid
      WHERE book_character_id = ${fromBookCharacterId}::uuid
    `;
  }

  async reparentNoteLinks(
    { fromBookCharacterId, toBookCharacterId }: FactReparent,
    client: Prisma.TransactionClient,
  ): Promise<number> {
    return client.$executeRaw`
      INSERT INTO note_characters (note_id, book_character_id)
      SELECT note_id, ${toBookCharacterId}::uuid
      FROM note_characters
      WHERE book_character_id = ${fromBookCharacterId}::uuid
      ON CONFLICT DO NOTHING
    `;
  }

  async repointAliases(
    { ids, survivorId }: { ids: string[]; survivorId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterAlias.updateMany({
      data: { characterId: survivorId },
      where: { id: { in: ids } },
    });
  }

  async repointBookCharacters(
    { ids, survivorId }: { ids: string[]; survivorId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.bookCharacter.updateMany({
      data: { characterId: survivorId },
      where: { id: { in: ids } },
    });
  }

  async repointForms(
    { ids, survivorId }: { ids: string[]; survivorId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterForm.updateMany({
      data: { characterId: survivorId },
      where: { id: { in: ids } },
    });
  }

  async repointMemberships(
    { ids, survivorId }: { ids: string[]; survivorId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await client.characterGroupMembership.updateMany({
      data: { characterId: survivorId },
      where: { id: { in: ids } },
    });
  }

  async repointRelationship(
    repoint: RelationshipRepoint,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.characterRelationship.update({
      data: {
        sourceCharacterId: repoint.sourceCharacterId,
        sourceLabel: repoint.sourceLabel,
        targetCharacterId: repoint.targetCharacterId,
        targetLabel: repoint.targetLabel,
      },
      where: { id: repoint.id },
    });
  }

  async repointTags(
    { loserId, survivorId, tagIds }: { loserId: string; survivorId: string; tagIds: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (tagIds.length === 0) {
      return;
    }
    await client.characterTag.updateMany({
      data: { characterId: survivorId },
      where: { characterId: loserId, tagId: { in: tagIds } },
    });
  }

  async repointTheories(
    { loserId, survivorId, userId }: { loserId: string; survivorId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.characterTheory.updateMany({
      data: { characterId: survivorId },
      where: { characterId: loserId, userId },
    });
    return result.count;
  }

  async transferRelationshipBookStates(
    { stateIds, toRelationshipId }: RelationshipStateTransfer,
    client: Prisma.TransactionClient,
  ): Promise<number> {
    return client.$executeRaw`
      UPDATE character_relationship_book_states
      SET relationship_id = ${toRelationshipId}::uuid
      WHERE id = ANY(${stateIds}::uuid[])
    `;
  }
}
