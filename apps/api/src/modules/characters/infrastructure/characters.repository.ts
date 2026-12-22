import type {
  BookCharacterImportance,
  BookCharactersSort,
  CharacterListSort,
  Nullable,
} from "@app/shared";

import { Injectable } from "@nestjs/common";
import { z } from "zod";

import type { TrashStamp } from "../../../core/trash-retention.js";
import type {
  BookCharacterModel,
  CharacterModel,
  MediaAssetModel,
} from "../../../generated/prisma/models.js";
import type { RosterVisibility } from "../domain/reading-context-window.js";
import type { SuggestionExclusions } from "../domain/suggestion-exclusions.js";

import {
  acquireAdvisoryLock,
  acquireSharedAdvisoryLock,
} from "../../../core/database/advisory-lock.js";
import { escapeLikePattern } from "../../../core/database/like-pattern.js";
import { PrismaService } from "../../../core/database/prisma.service.js";
import { SOFT_DELETE_SCOPE } from "../../../core/database/soft-delete.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { SPECIES_REF_ARGS } from "../../species/index.js";
import { bookCharacterImportanceRank } from "../domain/character-importance-order.js";
import { characterMergeLockFor } from "./character-merge-lock.js";

const CHARACTER_IMPORTANCE_CENTRAL = "central";
const CHARACTER_IMPORTANCE_MAJOR = "major";

const characterScopedAppearanceSelect = {
  bookId: true,
  characterId: true,
} satisfies Prisma.BookCharacterSelect;

const characterBookOrderKeySelect = {
  book: {
    select: {
      id: true,
      partNumber: true,
      series: { select: { id: true, name: true } },
      title: true,
    },
  },
  characterId: true,
} satisfies Prisma.BookCharacterSelect;

const characterBookCoverSelect = {
  coverMedia: true,
  id: true,
} satisfies Prisma.BookSelect;

const detailsInclude = {
  aliases: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
  avatarMedia: true,
  bookAppearances: {
    include: {
      book: {
        select: {
          coverMedia: true,
          id: true,
          partNumber: true,
          series: { select: { id: true, name: true } },
          title: true,
        },
      },
      portraitMedia: true,
      roles: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
      speciesOverride: SPECIES_REF_ARGS,
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    where: { book: SOFT_DELETE_SCOPE.active },
  },
  forms: {
    include: { portraitMedia: true },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
  },
  species: SPECIES_REF_ARGS,
} satisfies Prisma.CharacterInclude;

const rosterSummarySelect = {
  character: {
    select: { avatarMedia: true, entityKind: true, id: true, isFavorite: true, name: true },
  },
  displayName: true,
  displayNameIsSpoiler: true,
  id: true,
  importance: true,
  isPovCharacter: true,
  portraitIsSpoiler: true,
  portraitMedia: true,
  portraitMediaId: true,
  status: true,
  statusIsSpoiler: true,
} satisfies Prisma.BookCharacterSelect;

const rosterPageSelect = {
  ...rosterSummarySelect,
  character: {
    select: {
      ...rosterSummarySelect.character.select,
      gender: true,
      neutralDescription: true,
      species: SPECIES_REF_ARGS,
    },
  },
  description: true,
  descriptionIsSpoiler: true,
  roles: {
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: { customRole: true, id: true, isSpoiler: true, position: true, roleType: true },
  },
  speciesOverride: SPECIES_REF_ARGS,
  speciesOverrideId: true,
  speciesOverrideIsSpoiler: true,
  statusCustomText: true,
} satisfies Prisma.BookCharacterSelect;

const globalSummaryInclude = {
  _count: { select: { bookAppearances: { where: { book: SOFT_DELETE_SCOPE.active } } } },
  avatarMedia: true,
  species: SPECIES_REF_ARGS,
  tags: {
    orderBy: [{ tag: { name: "asc" } }, { tag: { normalizedName: "asc" } }],
    select: { tag: { select: { color: true, id: true, name: true } } },
  },
} satisfies Prisma.CharacterInclude;

function readerSummaryInclude(sourceBookIds: readonly string[]) {
  const sourceAppearances = { book: SOFT_DELETE_SCOPE.active, bookId: { in: [...sourceBookIds] } };
  return {
    ...globalSummaryInclude,
    _count: { select: { bookAppearances: { where: sourceAppearances } } },
  } satisfies Prisma.CharacterInclude;
}

const seriesAppearanceInclude = {
  book: { select: { id: true, partNumber: true } },
  character: {
    select: { avatarMedia: true, entityKind: true, id: true, isFavorite: true, name: true },
  },
  portraitMedia: true,
} satisfies Prisma.BookCharacterInclude;

const seriesProfileInclude = {
  aliases: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
  avatarMedia: true,
  bookAppearances: {
    include: {
      portraitMedia: true,
      roles: { orderBy: [{ position: "asc" }, { createdAt: "asc" }] },
    },
    orderBy: [{ createdAt: "asc" }],
    where: { book: SOFT_DELETE_SCOPE.active },
  },
  species: SPECIES_REF_ARGS,
} satisfies Prisma.CharacterInclude;

const purgeSelect = {
  avatarMediaId: true,
  bookAppearances: { select: { portraitMediaId: true } },
  deletedAt: true,
  forms: { select: { portraitMediaId: true } },
} satisfies Prisma.CharacterSelect;

const graphNodeSelect = {
  avatarMedia: true,
  entityKind: true,
  gender: true,
  id: true,
  isFavorite: true,
  name: true,
  updatedAt: true,
} satisfies Prisma.CharacterSelect;

const readerBookSelect = {
  id: true,
  partNumber: true,
  readingProgress: { select: { currentPage: true, finishedAt: true } },
  readingStatus: true,
  seriesId: true,
  title: true,
} satisfies Prisma.BookSelect;

const readerSourceBookSelect = {
  id: true,
  partNumber: true,
  readingProgress: { select: { currentPage: true } },
  readingStatus: true,
  seriesId: true,
} satisfies Prisma.BookSelect;

const seriesBookSelect = {
  createdAt: true,
  id: true,
  partNumber: true,
  readingProgress: { select: { currentPage: true } },
  readingStatus: true,
} satisfies Prisma.BookSelect;

const GLOBAL_CHARACTER_ORDER_BY: Record<
  CharacterListSort,
  Prisma.CharacterOrderByWithRelationInput[]
> = {
  name: [{ name: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  recently_added: [{ createdAt: "desc" }, { name: "asc" }, { id: "asc" }],
  recently_updated: [{ updatedAt: "desc" }, { name: "asc" }, { id: "asc" }],
};

const ROSTER_ORDER_BY: Record<BookCharactersSort, Prisma.BookCharacterOrderByWithRelationInput[]> =
  {
    importance: [
      { importanceRank: "asc" },
      { character: { name: "asc" } },
      { createdAt: "asc" },
      { id: "asc" },
    ],
    manual: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    name: [{ character: { name: "asc" } }, { createdAt: "asc" }, { id: "asc" }],
  };

const UNFILTERED_ROSTER: RosterCriteria = {
  characterIds: undefined,
  favoritesOnly: false,
  importance: [],
  povOnly: false,
  search: undefined,
};

export type BookCharacterSummaryAggregate = {
  byImportance: { count: number; importance: string }[];
  favoritesCount: number;
  povCount: number;
  totalVisibleCharacters: number;
};

export type BookContextRow = {
  id: string;
  partNumber: Nullable<number>;
  seriesId: Nullable<string>;
};

export type CharacterBookCoverRow = Prisma.BookGetPayload<{
  select: typeof characterBookCoverSelect;
}>;

export type CharacterBookOrderKeyRow = Prisma.BookCharacterGetPayload<{
  select: typeof characterBookOrderKeySelect;
}>;

export type CharacterDeletionImpact = {
  aliasCount: number;
  appearanceCount: number;
  factCount: number;
  formCount: number;
  groupCount: number;
  roleCount: number;
  tagCount: number;
  theoryCount: number;
  unlinkedNoteCount: number;
};

export type CharacterDetailsRow = Prisma.CharacterGetPayload<{ include: typeof detailsInclude }>;

export type CharacterDuplicateSignals = {
  aliases: { normalizedName: string }[];
  bookAppearances: { book: { seriesId: Nullable<string> } }[];
  name: string;
  normalizedName: string;
};

export type CharacterGlobalSummaryRow = Prisma.CharacterGetPayload<{
  include: typeof globalSummaryInclude;
}>;

export type CharacterLeaderRow = {
  avatarMedia: Nullable<MediaAssetModel>;
  id: string;
  name: string;
};

export type CharacterPurgeRow = Prisma.CharacterGetPayload<{ select: typeof purgeSelect }>;

export type CharacterScopedAppearanceRow = Prisma.BookCharacterGetPayload<{
  select: typeof characterScopedAppearanceSelect;
}>;

export type CharacterSeriesProfileRow = Prisma.CharacterGetPayload<{
  include: typeof seriesProfileInclude;
}>;

export type CharacterUnlinkImpact = {
  aliasCount: number;
  factCount: number;
  roleCount: number;
  unlinkedNoteCount: number;
};

export type CreateAliasData = {
  bookId: Nullable<string>;
  isSpoiler: boolean;
  name: string;
  normalizedName: string;
  position: number;
  type: string;
};

export type CreateBookCharacterData = {
  appearanceNotes: Nullable<string>;
  appearanceNotesIsSpoiler: boolean;
  attitude: Nullable<string>;
  bookId: string;
  characterId: string;
  description: Nullable<string>;
  descriptionIsSpoiler: boolean;
  displayName: Nullable<string>;
  displayNameIsSpoiler: boolean;
  firstAppearanceAudioSeconds: Nullable<number>;
  firstAppearanceChapter: Nullable<string>;
  firstAppearanceNote: Nullable<string>;
  firstAppearancePage: Nullable<number>;
  importance: string;
  isPovCharacter: boolean;
  isUnreliableNarrator: boolean;
  isUnreliableNarratorSpoiler: boolean;
  narratorType: Nullable<string>;
  personalImpression: Nullable<string>;
  personalImpressionIsSpoiler: boolean;
  portraitIsSpoiler: boolean;
  portraitMediaId: Nullable<string>;
  roles: CreateRoleData[];
  sortOrder: Nullable<number>;
  speciesOverrideId: Nullable<string>;
  speciesOverrideIsSpoiler: boolean;
  status: string;
  statusCustomText: Nullable<string>;
  statusIsSpoiler: boolean;
};

export type CreateCharacterData = {
  aliases: CreateAliasData[];
  avatarMediaId: Nullable<string>;
  customGender: Nullable<string>;
  entityKind: string;
  gender: string;
  globalAttitude: Nullable<string>;
  isFavorite: boolean;
  name: string;
  neutralDescription: Nullable<string>;
  normalizedName: string;
  pronouns: Nullable<string>;
  speciesId: Nullable<string>;
  userId: string;
};

export type CreateRoleData = {
  customRole: Nullable<string>;
  isSpoiler: boolean;
  position: number;
  roleType: string;
};

export type GlobalCharacterFilter = {
  archived: boolean;
  attitudes: string[] | undefined;
  bookId: string | undefined;
  contextBookId: string | undefined;
  duplicateNormalizedNames: string[] | undefined;
  favorite: boolean | undefined;
  genders: string[] | undefined;
  groupIds: string[] | undefined;
  hasPersonalImpression: boolean | undefined;
  hasSpoilers: boolean | undefined;
  importances: string[] | undefined;
  multipleBookCharacterIds: string[] | undefined;
  roleTypes: string[] | undefined;
  search: string | undefined;
  seriesId: string | undefined;
  sourceBookIds: string[];
  speciesIds: string[] | undefined;
  tagIds: string[] | undefined;
  userId: string;
};

export type GraphNodeRow = {
  avatarMedia: Nullable<MediaAssetModel>;
  bookAppearances: {
    bookId: string;
    createdAt: Date;
    displayName: Nullable<string>;
    displayNameIsSpoiler: boolean;
    importance: string;
    portraitIsSpoiler: boolean;
    portraitMedia: Nullable<MediaAssetModel>;
    portraitMediaId: Nullable<string>;
  }[];
  entityKind: string;
  gender: string;
  id: string;
  isFavorite: boolean;
  name: string;
  updatedAt: Date;
};

export type ReaderBookRow = Prisma.BookGetPayload<{ select: typeof readerBookSelect }>;

export type ReaderSourceBookRow = Prisma.BookGetPayload<{ select: typeof readerSourceBookSelect }>;

export type RosterPageRow = Prisma.BookCharacterGetPayload<{ select: typeof rosterPageSelect }>;

export type RosterSummaryRow = Prisma.BookCharacterGetPayload<{
  select: typeof rosterSummarySelect;
}>;

export type SeriesAppearanceRow = Prisma.BookCharacterGetPayload<{
  include: typeof seriesAppearanceInclude;
}>;

export type SeriesBookRow = Prisma.BookGetPayload<{ select: typeof seriesBookSelect }>;

export type UpdateBookCharacterData = {
  appearanceNotes?: Nullable<string>;
  appearanceNotesIsSpoiler?: boolean;
  attitude?: Nullable<string>;
  description?: Nullable<string>;
  descriptionIsSpoiler?: boolean;
  displayName?: Nullable<string>;
  displayNameIsSpoiler?: boolean;
  firstAppearanceAudioSeconds?: Nullable<number>;
  firstAppearanceChapter?: Nullable<string>;
  firstAppearanceNote?: Nullable<string>;
  firstAppearancePage?: Nullable<number>;
  importance?: string;
  isPovCharacter?: boolean;
  isUnreliableNarrator?: boolean;
  isUnreliableNarratorSpoiler?: boolean;
  narratorType?: Nullable<string>;
  personalImpression?: Nullable<string>;
  personalImpressionIsSpoiler?: boolean;
  portraitIsSpoiler?: boolean;
  portraitMediaId?: Nullable<string>;
  sortOrder?: Nullable<number>;
  speciesOverrideId?: Nullable<string>;
  speciesOverrideIsSpoiler?: boolean;
  status?: string;
  statusCustomText?: Nullable<string>;
  statusIsSpoiler?: boolean;
};

export type UpdateCharacterData = {
  avatarMediaId?: Nullable<string>;
  customGender?: Nullable<string>;
  entityKind?: string;
  gender?: string;
  globalAttitude?: Nullable<string>;
  isFavorite?: boolean;
  name?: string;
  neutralDescription?: Nullable<string>;
  normalizedName?: string;
  pronouns?: Nullable<string>;
  speciesId?: Nullable<string>;
};

type ListRosterInput = RosterFilter & {
  skip: number;
  sort: BookCharactersSort;
  take: number;
};

type ReaderSourceScope = {
  contextBookId: string | undefined;
  sourceBookIds: readonly string[];
};

type RosterCriteria = {
  characterIds: string[] | undefined;
  favoritesOnly: boolean;
  importance: BookCharacterImportance[];
  povOnly: boolean;
  search: string | undefined;
};

type RosterFilter = RosterCriteria & {
  bookId: string;
  userId: string;
  visibility: RosterVisibility;
};

@Injectable()
export class CharactersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async acquireMergeGuard(
    { userId }: { userId: string },
    client: Prisma.TransactionClient,
  ): Promise<void> {
    await acquireSharedAdvisoryLock(characterMergeLockFor(userId), client);
  }

  async aggregateBookCharacterSummary({
    bookId,
    userId,
    visibility,
  }: {
    bookId: string;
    userId: string;
    visibility: RosterVisibility;
  }): Promise<BookCharacterSummaryAggregate> {
    const visibleWhere = buildRosterWhere({ ...UNFILTERED_ROSTER, bookId, userId, visibility });

    const [byImportanceRows, povCount, favoritesCount] = await Promise.all([
      this.prisma.bookCharacter.groupBy({
        _count: { _all: true },
        by: ["importance"],
        where: visibleWhere,
      }),
      this.prisma.bookCharacter.count({ where: { ...visibleWhere, isPovCharacter: true } }),
      this.prisma.bookCharacter.count({
        where: {
          ...visibleWhere,
          character: { ...characterRosterScope(userId), isFavorite: true },
        },
      }),
    ]);

    const byImportance = byImportanceRows.map((row) => ({
      count: row._count._all,
      importance: row.importance,
    }));

    return {
      byImportance,
      favoritesCount,
      povCount,
      totalVisibleCharacters: byImportance.reduce((total, entry) => total + entry.count, 0),
    };
  }

  async countDeletionImpact(
    { characterId }: { characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<CharacterDeletionImpact> {
    const [
      appearanceCount,
      roleCount,
      aliasCount,
      tagCount,
      formCount,
      groupCount,
      theoryCount,
      factCount,
      unlinkedNoteCount,
    ] = await Promise.all([
      client.bookCharacter.count({
        where: { ...READER_SAFE_IMPACT_SCOPE.appearance, characterId },
      }),
      client.bookCharacterRole.count({
        where: {
          ...READER_SAFE_IMPACT_SCOPE.role,
          bookCharacter: { ...READER_SAFE_IMPACT_SCOPE.appearance, characterId },
        },
      }),
      client.characterAlias.count({
        where: { ...READER_SAFE_IMPACT_SCOPE.alias, characterId },
      }),
      client.characterTag.count({ where: { characterId } }),
      client.characterForm.count({
        where: { ...READER_SAFE_IMPACT_SCOPE.form, characterId },
      }),
      client.characterGroupMembership.count({
        where: { ...READER_SAFE_IMPACT_SCOPE.groupMembership, characterId },
      }),
      client.characterTheory.count({
        where: { ...READER_SAFE_IMPACT_SCOPE.theory, characterId },
      }),
      client.characterFact.count({
        where: { bookCharacter: { ...READER_SAFE_IMPACT_SCOPE.appearance, characterId } },
      }),
      client.note.count({
        where: {
          ...READER_SAFE_IMPACT_SCOPE.note,
          characterLinks: { some: { bookCharacter: { characterId } } },
        },
      }),
    ]);
    return {
      aliasCount,
      appearanceCount,
      factCount,
      formCount,
      groupCount,
      roleCount,
      tagCount,
      theoryCount,
      unlinkedNoteCount,
    };
  }

  countGlobalSummaries(filter: GlobalCharacterFilter): Promise<number> {
    return this.prisma.character.count({ where: buildGlobalCharacterWhere(filter) });
  }

  countOwnedCharacters(
    { characterIds, userId }: { characterIds: string[]; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    return client.character.count({
      where: {
        deletedAt: null,
        id: { in: characterIds },
        userId,
      },
    });
  }

  countRoster(filter: RosterFilter): Promise<number> {
    return this.prisma.bookCharacter.count({ where: buildRosterWhere(filter) });
  }

  async countUnlinkImpact(
    {
      bookCharacterId,
      bookId,
      characterId,
    }: { bookCharacterId: string; bookId: string; characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<CharacterUnlinkImpact> {
    const [roleCount, aliasCount, factCount, unlinkedNoteCount] = await Promise.all([
      client.bookCharacterRole.count({
        where: {
          ...READER_SAFE_IMPACT_SCOPE.role,
          bookCharacter: READER_SAFE_IMPACT_SCOPE.appearance,
          bookCharacterId,
        },
      }),
      client.characterAlias.count({
        where: { ...READER_SAFE_IMPACT_SCOPE.alias, bookId, characterId },
      }),
      client.characterFact.count({
        where: { bookCharacter: READER_SAFE_IMPACT_SCOPE.appearance, bookCharacterId },
      }),
      client.note.count({
        where: { ...READER_SAFE_IMPACT_SCOPE.note, characterLinks: { some: { bookCharacterId } } },
      }),
    ]);
    return { aliasCount, factCount, roleCount, unlinkedNoteCount };
  }

  createBookCharacter(
    data: CreateBookCharacterData,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<BookCharacterModel> {
    const { roles, ...rest } = data;
    return client.bookCharacter.create({
      data: {
        ...rest,
        importanceRank: bookCharacterImportanceRank(rest.importance),
        roles: { create: roles.map((role) => ({ ...role })) },
      },
    });
  }

  createCharacter(
    data: CreateCharacterData,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<CharacterModel> {
    const { aliases, ...rest } = data;
    return client.character.create({
      data: { ...rest, aliases: { create: aliases.map((alias) => ({ ...alias })) } },
    });
  }

  async deleteBookCharacter(
    { bookCharacterId }: { bookCharacterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.bookCharacter.delete({ where: { id: bookCharacterId } });
  }

  async existsLink(
    { bookId, characterId }: { bookId: string; characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<boolean> {
    const found = await client.bookCharacter.findUnique({
      select: { id: true },
      where: { bookId_characterId: { bookId, characterId } },
    });
    return found !== null;
  }

  async existsOwnedSeries({
    seriesId,
    userId,
  }: {
    seriesId: string;
    userId: string;
  }): Promise<boolean> {
    const found = await this.prisma.series.findFirst({
      select: { id: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: seriesId, userId },
    });
    return found !== null;
  }

  async findAppearanceLeaders({
    limit,
    sourceBookIds,
    userId,
  }: {
    limit: number;
    sourceBookIds: readonly string[];
    userId: string;
  }): Promise<{ appearanceCount: number; leaderCount: number; leaders: CharacterLeaderRow[] }> {
    const groups = await this.prisma.bookCharacter.groupBy({
      _count: { characterId: true },
      by: ["characterId"],
      orderBy: { _count: { characterId: "desc" } },
      where: {
        book: SOFT_DELETE_SCOPE.active,
        bookId: { in: [...sourceBookIds] },
        character: catalogCharacterScope(userId),
      },
    });

    const top = groups.at(0);
    if (top === undefined) return { appearanceCount: 0, leaderCount: 0, leaders: [] };

    const appearanceCount = top._count.characterId;
    const tied = groups.filter((group) => group._count.characterId === appearanceCount);
    const leaders = await this.prisma.character.findMany({
      orderBy: [{ normalizedName: "asc" }, { id: "asc" }],
      select: { avatarMedia: true, id: true, name: true },
      take: limit,
      where: { id: { in: tied.map((group) => group.characterId) } },
    });

    return { appearanceCount, leaderCount: tied.length, leaders };
  }

  findCharacterDuplicateSignals({
    characterId,
    userId,
  }: {
    characterId: string;
    userId: string;
  }): Promise<Nullable<CharacterDuplicateSignals>> {
    return this.prisma.character.findFirst({
      select: {
        aliases: { select: { normalizedName: true } },
        bookAppearances: {
          select: { book: { select: { seriesId: true } } },
          where: { book: SOFT_DELETE_SCOPE.active },
        },
        name: true,
        normalizedName: true,
      },
      where: { deletedAt: null, id: characterId, userId },
    });
  }

  findDeletionState({
    characterId,
    userId,
  }: {
    characterId: string;
    userId: string;
  }): Promise<Nullable<{ deletedAt: Nullable<Date> }>> {
    return this.prisma.character.findFirst({
      select: { deletedAt: true },
      where: { id: characterId, userId },
    });
  }

  findDuplicateCandidates({
    excludeCharacterId,
    limit,
    normalizedNames,
    seriesIds,
    similarName,
    userId,
  }: {
    excludeCharacterId: string | undefined;
    limit: number;
    normalizedNames: string[];
    seriesIds: string[];
    similarName: string | undefined;
    userId: string;
  }): Promise<CharacterGlobalSummaryRow[]> {
    const or: Prisma.CharacterWhereInput[] = [];
    if (normalizedNames.length > 0) {
      or.push({ normalizedName: { in: normalizedNames } });
      or.push({ aliases: { some: { normalizedName: { in: normalizedNames } } } });
    }
    if (seriesIds.length > 0 && similarName !== undefined) {
      or.push({
        AND: [
          { name: { contains: escapeLikePattern(similarName), mode: "insensitive" } },
          {
            bookAppearances: {
              some: { book: { ...SOFT_DELETE_SCOPE.active, seriesId: { in: seriesIds } } },
            },
          },
        ],
      });
    }
    if (or.length === 0) {
      return Promise.resolve([]);
    }

    const where: Prisma.CharacterWhereInput = {
      deletedAt: null,
      OR: or,
      userId,
    };
    if (excludeCharacterId !== undefined) {
      where.id = { not: excludeCharacterId };
    }
    return this.prisma.character.findMany({
      include: globalSummaryInclude,
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
      take: limit,
      where,
    });
  }

  async findDuplicateNormalizedNames({
    archived,
    sourceBookIds,
    userId,
  }: {
    archived: boolean;
    sourceBookIds: readonly string[];
    userId: string;
  }): Promise<string[]> {
    const groups = await this.prisma.character.groupBy({
      _count: { normalizedName: true },
      by: ["normalizedName"],
      having: { normalizedName: { _count: { gt: 1 } } },
      where: {
        ...readerPresenceWhere(sourceBookIds),
        archivedAt: archived ? { not: null } : null,
        deletedAt: null,
        userId,
      },
    });
    return groups.map((group) => group.normalizedName);
  }

  findForPurge(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<CharacterPurgeRow>> {
    return client.character.findFirst({
      select: purgeSelect,
      where: { id: characterId, userId },
    });
  }

  findOwnedBookCharacter(
    { bookId, characterId, userId }: { bookId: string; characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<BookCharacterModel>> {
    return client.bookCharacter.findFirst({
      where: { bookId, character: { deletedAt: null, userId }, characterId },
    });
  }

  findOwnedBookContext({
    bookId,
    userId,
  }: {
    bookId: string;
    userId: string;
  }): Promise<Nullable<BookContextRow>> {
    return this.prisma.book.findFirst({
      select: { id: true, partNumber: true, seriesId: true },
      where: { ...SOFT_DELETE_SCOPE.active, id: bookId, userId },
    });
  }

  findOwnedCharacterBare(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<CharacterModel>> {
    return client.character.findFirst({ where: { deletedAt: null, id: characterId, userId } });
  }

  findOwnedCharacterDetails(
    { bookId, characterId, userId }: { bookId?: string; characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<CharacterDetailsRow>> {
    return client.character.findFirst({
      include: {
        ...detailsInclude,
        bookAppearances: {
          ...detailsInclude.bookAppearances,
          where:
            bookId === undefined
              ? { book: SOFT_DELETE_SCOPE.active }
              : { book: SOFT_DELETE_SCOPE.active, bookId },
        },
      },
      where: { deletedAt: null, id: characterId, userId },
    });
  }

  findOwnedCharacterDetailsInBooks(
    {
      allowedBookIds,
      characterId,
      userId,
    }: { allowedBookIds: string[]; characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<CharacterDetailsRow>> {
    return client.character.findFirst({
      include: {
        ...detailsInclude,
        bookAppearances: {
          ...detailsInclude.bookAppearances,
          where: { book: SOFT_DELETE_SCOPE.active, bookId: { in: allowedBookIds } },
        },
      },
      where: { deletedAt: null, id: characterId, userId },
    });
  }

  findPurgeCandidates(
    { limit, now }: { limit: number; now: Date },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<{ id: string; userId: string }[]> {
    return client.character.findMany({
      orderBy: { purgeAt: "asc" },
      select: { id: true, userId: true },
      take: limit,
      where: SOFT_DELETE_SCOPE.overdue(now),
    });
  }

  findSeriesCharacterProfile(
    {
      allowedBookIds,
      characterId,
      userId,
    }: { allowedBookIds: string[]; characterId: string; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<Nullable<CharacterSeriesProfileRow>> {
    return client.character.findFirst({
      include: {
        ...seriesProfileInclude,
        bookAppearances: {
          ...seriesProfileInclude.bookAppearances,
          where: {
            book: SOFT_DELETE_SCOPE.active,
            bookId: { in: allowedBookIds },
          },
        },
      },
      where: { deletedAt: null, id: characterId, userId },
    });
  }

  async hardDeleteIfTrashed(
    { characterId, now, userId }: { characterId: string; now: Date; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.character.deleteMany({
      where: { ...SOFT_DELETE_SCOPE.overdue(now), id: characterId, userId },
    });
    return result.count;
  }

  listAppearancesForCharacters({
    characterIds,
    userId,
  }: {
    characterIds: string[];
    userId: string;
  }): Promise<CharacterScopedAppearanceRow[]> {
    if (characterIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.prisma.bookCharacter.findMany({
      select: characterScopedAppearanceSelect,
      where: {
        book: SOFT_DELETE_SCOPE.active,
        character: { deletedAt: null, userId },
        characterId: { in: characterIds },
      },
    });
  }

  listBookCovers({
    bookIds,
    userId,
  }: {
    bookIds: string[];
    userId: string;
  }): Promise<CharacterBookCoverRow[]> {
    if (bookIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.prisma.book.findMany({
      select: characterBookCoverSelect,
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
  }

  listBookLinks(
    { bookIds, characterIds }: { bookIds: string[]; characterIds: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<{ bookId: string; characterId: string }[]> {
    if (bookIds.length === 0 || characterIds.length === 0) {
      return Promise.resolve([]);
    }
    return client.bookCharacter.findMany({
      select: { bookId: true, characterId: true },
      where: { bookId: { in: bookIds }, characterId: { in: characterIds } },
    });
  }

  listBookOrderKeys({
    characterIds,
    sourceBookIds,
    userId,
  }: {
    characterIds: string[];
    sourceBookIds: readonly string[];
    userId: string;
  }): Promise<CharacterBookOrderKeyRow[]> {
    if (characterIds.length === 0 || sourceBookIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.prisma.bookCharacter.findMany({
      select: characterBookOrderKeySelect,
      where: {
        book: { ...SOFT_DELETE_SCOPE.active, userId },
        bookId: { in: [...sourceBookIds] },
        character: { deletedAt: null, userId },
        characterId: { in: characterIds },
      },
    });
  }

  listGlobalSummaries({
    filter,
    skip,
    sort,
    take,
  }: {
    filter: GlobalCharacterFilter;
    skip: number;
    sort: CharacterListSort;
    take: number;
  }): Promise<CharacterGlobalSummaryRow[]> {
    return this.prisma.character.findMany({
      include: readerSummaryInclude(filter.sourceBookIds),
      orderBy: GLOBAL_CHARACTER_ORDER_BY[sort],
      skip,
      take,
      where: buildGlobalCharacterWhere(filter),
    });
  }

  listGraphNodes({
    bookIds,
    characterIds,
    userId,
  }: {
    bookIds: string[];
    characterIds: string[];
    userId: string;
  }): Promise<GraphNodeRow[]> {
    if (characterIds.length === 0) {
      return Promise.resolve([]);
    }
    return this.prisma.character.findMany({
      select: {
        ...graphNodeSelect,
        bookAppearances: {
          select: {
            bookId: true,
            createdAt: true,
            displayName: true,
            displayNameIsSpoiler: true,
            importance: true,
            portraitIsSpoiler: true,
            portraitMedia: true,
            portraitMediaId: true,
          },
          where: { book: SOFT_DELETE_SCOPE.active, bookId: { in: bookIds } },
        },
      },
      where: { deletedAt: null, id: { in: characterIds }, userId },
    });
  }

  async listMultipleBookCharacterIds({
    sourceBookIds,
    userId,
  }: {
    sourceBookIds: readonly string[];
    userId: string;
  }): Promise<string[]> {
    const groups = await this.prisma.bookCharacter.groupBy({
      by: ["characterId"],
      having: { characterId: { _count: { gt: 1 } } },
      where: {
        book: SOFT_DELETE_SCOPE.active,
        bookId: { in: [...sourceBookIds] },
        character: catalogCharacterScope(userId),
      },
    });
    return groups.map((group) => group.characterId);
  }

  listOwnedReaderBooks(
    { bookIds, userId }: { bookIds: string[]; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReaderBookRow[]> {
    if (bookIds.length === 0) {
      return Promise.resolve([]);
    }
    return client.book.findMany({
      select: readerBookSelect,
      where: { ...SOFT_DELETE_SCOPE.active, id: { in: bookIds }, userId },
    });
  }

  listOwnedSourceBooks(
    { bookIds, userId }: { bookIds: readonly string[] | undefined; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<ReaderSourceBookRow[]> {
    if (bookIds !== undefined && bookIds.length === 0) {
      return Promise.resolve([]);
    }
    const where: Prisma.BookWhereInput = { ...SOFT_DELETE_SCOPE.active, userId };
    if (bookIds !== undefined) {
      where.id = { in: [...bookIds] };
    }
    return client.book.findMany({ select: readerSourceBookSelect, where });
  }

  listRoster({ skip, sort, take, ...filter }: ListRosterInput): Promise<RosterPageRow[]> {
    return this.prisma.bookCharacter.findMany({
      orderBy: ROSTER_ORDER_BY[sort],
      select: rosterPageSelect,
      skip,
      take,
      where: buildRosterWhere(filter),
    });
  }

  listSeriesAppearances({
    bookIds,
    search,
    userId,
  }: {
    bookIds: string[];
    search: string | undefined;
    userId: string;
  }): Promise<SeriesAppearanceRow[]> {
    const where: Prisma.BookCharacterWhereInput = {
      bookId: { in: bookIds },
      character: { deletedAt: null, userId },
    };
    if (search !== undefined) {
      const contains = { contains: escapeLikePattern(search), mode: "insensitive" } as const;
      where.OR = [
        { character: { name: contains } },
        { displayName: contains, displayNameIsSpoiler: false },
        {
          character: {
            aliases: { some: { ...aliasesInSources(bookIds), isSpoiler: false, name: contains } },
          },
        },
      ];
    }
    return this.prisma.bookCharacter.findMany({
      include: seriesAppearanceInclude,
      orderBy: [{ createdAt: "asc" }],
      where,
    });
  }

  listSeriesBooks({
    seriesId,
    userId,
  }: {
    seriesId: string;
    userId: string;
  }): Promise<SeriesBookRow[]> {
    return this.prisma.book.findMany({
      orderBy: [{ partNumber: { nulls: "last", sort: "asc" } }, { createdAt: "asc" }],
      select: seriesBookSelect,
      where: { ...SOFT_DELETE_SCOPE.active, seriesId, userId },
    });
  }

  listSeriesScopedAppearances({
    seriesId,
    userId,
  }: {
    seriesId: string;
    userId: string;
  }): Promise<CharacterScopedAppearanceRow[]> {
    return this.prisma.bookCharacter.findMany({
      select: characterScopedAppearanceSelect,
      where: {
        book: { ...SOFT_DELETE_SCOPE.active, seriesId },
        character: { deletedAt: null, userId },
      },
    });
  }

  async listSuggestions({
    bookId,
    exclusions,
    limit,
    search,
    seriesId,
    sourceBookIds,
    userId,
  }: {
    bookId: string;
    exclusions: SuggestionExclusions;
    limit: number;
    search: string | undefined;
    seriesId: Nullable<string>;
    sourceBookIds: readonly string[];
    userId: string;
  }): Promise<CharacterGlobalSummaryRow[]> {
    const include = readerSummaryInclude(sourceBookIds);
    const and: Prisma.CharacterWhereInput[] = [readerPresenceWhere(sourceBookIds)];
    if (search !== undefined) {
      const contains = { contains: escapeLikePattern(search), mode: "insensitive" } as const;
      and.push({
        OR: [
          { name: contains },
          {
            aliases: {
              some: { ...aliasesInSources(sourceBookIds), isSpoiler: false, name: contains },
            },
          },
        ],
      });
    }
    const baseWhere: Prisma.CharacterWhereInput = {
      AND: and,
      archivedAt: null,
      bookAppearances: { none: { bookId } },
      deletedAt: null,
      userId,
    };

    const sameSeries =
      seriesId === null
        ? []
        : await this.prisma.character.findMany({
            include,
            orderBy: [{ name: "asc" }, { createdAt: "asc" }],
            take: limit,
            where: {
              ...baseWhere,
              bookAppearances: {
                none: { bookId },
                some: {
                  book: { ...SOFT_DELETE_SCOPE.active, seriesId },
                  bookId: { in: [...sourceBookIds] },
                },
              },
              id: { notIn: exclusions.excludedCharacterIds },
            },
          });

    const remaining = limit - sameSeries.length;
    if (remaining <= 0) {
      return sameSeries;
    }

    const excludeIds = [...exclusions.excludedCharacterIds, ...sameSeries.map((row) => row.id)];
    const others = await this.prisma.character.findMany({
      include,
      orderBy: [{ name: "asc" }, { createdAt: "asc" }],
      take: remaining,
      where: { ...baseWhere, id: { notIn: excludeIds } },
    });
    return [...sameSeries, ...others];
  }

  async listTopBookCharacters({
    bookId,
    limit,
    userId,
    visibility,
  }: {
    bookId: string;
    limit: number;
    userId: string;
    visibility: RosterVisibility;
  }): Promise<RosterSummaryRow[]> {
    return this.prisma.bookCharacter.findMany({
      orderBy: [{ importanceRank: "asc" }, { character: { name: "asc" } }],
      select: rosterSummarySelect,
      take: limit,
      where: {
        ...buildRosterWhere({ ...UNFILTERED_ROSTER, bookId, userId, visibility }),
        importance: { in: [CHARACTER_IMPORTANCE_CENTRAL, CHARACTER_IMPORTANCE_MAJOR] },
      },
    });
  }

  async lockActiveOwnedForDeletion(
    { characterId, userId }: { characterId: string; userId: string },
    client: Prisma.TransactionClient,
  ): Promise<boolean> {
    await acquireAdvisoryLock(characterMergeLockFor(userId), client);
    const lockedRows = await client.$queryRaw`
      SELECT owned_character.id::text AS "id"
      FROM characters owned_character
      WHERE owned_character.id = ${characterId}::uuid
        AND owned_character.user_id = ${userId}::uuid
        AND owned_character.deleted_at IS NULL
      FOR UPDATE
    `;
    return LockedCharacterRowsSchema.parse(lockedRows).length > 0;
  }

  async replaceAliases(
    {
      aliases,
      bookId,
      characterId,
    }: { aliases: CreateAliasData[]; bookId: Nullable<string>; characterId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.characterAlias.deleteMany({ where: { bookId, characterId } });
    if (aliases.length > 0) {
      await client.characterAlias.createMany({
        data: aliases.map((alias) => ({ ...alias, characterId })),
      });
    }
  }

  async replaceCharacterTags(
    { characterId, tagIds }: { characterId: string; tagIds: string[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.characterTag.deleteMany({ where: { characterId } });
    if (tagIds.length > 0) {
      await client.characterTag.createMany({
        data: tagIds.map((tagId) => ({ characterId, tagId })),
      });
    }
  }

  async replaceRoles(
    { bookCharacterId, roles }: { bookCharacterId: string; roles: CreateRoleData[] },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    await client.bookCharacterRole.deleteMany({ where: { bookCharacterId } });
    if (roles.length > 0) {
      await client.bookCharacterRole.createMany({
        data: roles.map((role) => ({ ...role, bookCharacterId })),
      });
    }
  }

  async restore(
    {
      characterId,
      expectedDeletedAt,
      userId,
    }: { characterId: string; expectedDeletedAt?: Date; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.character.updateMany({
      data: SOFT_DELETE_SCOPE.restored,
      where: {
        ...SOFT_DELETE_SCOPE.trashedGeneration(expectedDeletedAt),
        id: characterId,
        userId,
      },
    });
    return result.count;
  }

  async softDelete(
    { characterId, stamp, userId }: { characterId: string; stamp: TrashStamp; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<number> {
    const result = await client.character.updateMany({
      data: stamp,
      where: { ...SOFT_DELETE_SCOPE.active, id: characterId, userId },
    });
    return result.count;
  }

  updateBookCharacter(
    { bookCharacterId, data }: { bookCharacterId: string; data: UpdateBookCharacterData },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<BookCharacterModel> {
    return client.bookCharacter.update({
      data: withImportanceRank(data),
      where: { id: bookCharacterId },
    });
  }

  updateCharacter(
    {
      characterId,
      data,
      userId,
    }: { characterId: string; data: UpdateCharacterData; userId: string },
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<CharacterModel> {
    return client.character.update({ data, where: { id: characterId, userId } });
  }
}

function catalogCharacterScope(userId: string): Prisma.CharacterWhereInput {
  return { archivedAt: null, deletedAt: null, userId };
}

const LockedCharacterRowsSchema = z.array(z.object({ id: z.uuid() }));

const READER_SAFE_IMPACT_SCOPE: {
  alias: Prisma.CharacterAliasWhereInput;
  appearance: Prisma.BookCharacterWhereInput;
  form: Prisma.CharacterFormWhereInput;
  groupMembership: Prisma.CharacterGroupMembershipWhereInput;
  note: Prisma.NoteWhereInput;
  role: Prisma.BookCharacterRoleWhereInput;
  theory: Prisma.CharacterTheoryWhereInput;
} = {
  alias: {
    isSpoiler: false,
    OR: [{ bookId: null }, { book: SOFT_DELETE_SCOPE.active }],
  },
  appearance: { book: SOFT_DELETE_SCOPE.active },
  form: { isSpoiler: false },
  groupMembership: {
    group: {
      isSpoiler: false,
      OR: [{ seriesId: null }, { series: SOFT_DELETE_SCOPE.active }],
    },
    isSpoiler: false,
    OR: [{ bookId: null }, { book: SOFT_DELETE_SCOPE.active }],
  },
  note: {
    ...SOFT_DELETE_SCOPE.active,
    AND: [
      { OR: [{ bookId: null }, { book: SOFT_DELETE_SCOPE.active }] },
      { OR: [{ seriesId: null }, { series: SOFT_DELETE_SCOPE.active }] },
    ],
    isSpoiler: false,
  },
  role: { isSpoiler: false },
  theory: {
    AND: [
      { OR: [{ bookId: null }, { book: SOFT_DELETE_SCOPE.active }] },
      { OR: [{ seriesId: null }, { series: SOFT_DELETE_SCOPE.active }] },
    ],
    isSpoiler: false,
  },
};

const PERSONAL_IMPRESSION_APPEARANCE = {
  AND: [{ personalImpression: { not: null } }, { personalImpression: { not: "" } }],
  book: SOFT_DELETE_SCOPE.active,
} satisfies Prisma.BookCharacterWhereInput;

export function buildGlobalCharacterWhere(
  filter: GlobalCharacterFilter,
): Prisma.CharacterWhereInput {
  const {
    archived,
    attitudes,
    bookId,
    contextBookId,
    duplicateNormalizedNames,
    favorite,
    genders,
    groupIds,
    hasPersonalImpression,
    hasSpoilers,
    importances,
    multipleBookCharacterIds,
    roleTypes,
    search,
    seriesId,
    sourceBookIds,
    speciesIds,
    tagIds,
    userId,
  } = filter;

  const where: Prisma.CharacterWhereInput = {
    archivedAt: archived ? { not: null } : null,
    deletedAt: null,
    userId,
  };
  if (genders !== undefined) {
    where.gender = { in: genders };
  }
  if (speciesIds !== undefined) {
    where.speciesId = { in: speciesIds };
  }
  if (attitudes !== undefined) {
    where.globalAttitude = { in: attitudes };
  }
  if (favorite !== undefined) {
    where.isFavorite = favorite;
  }
  if (tagIds !== undefined) {
    where.tags = { some: { tagId: { in: tagIds } } };
  }
  if (duplicateNormalizedNames !== undefined) {
    where.normalizedName = { in: duplicateNormalizedNames };
  }
  if (multipleBookCharacterIds !== undefined) {
    where.id = { in: multipleBookCharacterIds };
  }

  const scope: ReaderSourceScope = { contextBookId, sourceBookIds };
  const scopeAppearance = (extra: Prisma.BookCharacterWhereInput): Prisma.BookCharacterWhereInput =>
    scopeAppearanceToReaderSources({ extra, scope });
  const scopeMembership = (
    extra: Prisma.CharacterGroupMembershipWhereInput,
  ): Prisma.CharacterGroupMembershipWhereInput => scopeMembershipToReaderSources({ extra, scope });

  const and: Prisma.CharacterWhereInput[] = [readerPresenceWhere(sourceBookIds)];
  if (importances !== undefined) {
    and.push({ bookAppearances: { some: scopeAppearance({ importance: { in: importances } }) } });
  }
  if (roleTypes !== undefined) {
    and.push({
      bookAppearances: {
        some: scopeAppearance({
          roles: {
            some: {
              isSpoiler: false,
              roleType: { in: roleTypes },
            },
          },
        }),
      },
    });
  }
  if (bookId !== undefined) {
    and.push({
      bookAppearances: {
        some: { AND: [{ book: SOFT_DELETE_SCOPE.active, bookId }, inReaderSources(sourceBookIds)] },
      },
    });
  }
  if (seriesId !== undefined) {
    and.push({
      bookAppearances: {
        some: {
          AND: [
            { book: { ...SOFT_DELETE_SCOPE.active, seriesId } },
            inReaderSources(sourceBookIds),
          ],
        },
      },
    });
  }
  if (groupIds !== undefined) {
    and.push({
      groupMemberships: {
        some: scopeMembership({
          group: { isSpoiler: false },
          groupId: { in: groupIds },
          isSpoiler: false,
        }),
      },
    });
  }
  if (hasPersonalImpression !== undefined) {
    const withImpression: Prisma.CharacterWhereInput = {
      bookAppearances: { some: scopeAppearance(PERSONAL_IMPRESSION_APPEARANCE) },
    };
    and.push(hasPersonalImpression ? withImpression : { NOT: withImpression });
  }
  if (hasSpoilers !== undefined) {
    const spoilerContent = buildHasSpoilerContentWhere({ scope, scopeAppearance });
    and.push(hasSpoilers ? spoilerContent : { NOT: spoilerContent });
  }
  if (search !== undefined) {
    const contains = { contains: escapeLikePattern(search), mode: "insensitive" } as const;
    and.push({
      OR: [
        { name: contains },
        {
          aliases: {
            some: {
              AND: [aliasesInScope(scope)],
              isSpoiler: false,
              name: contains,
            },
          },
        },
        {
          bookAppearances: {
            some: scopeAppearance({
              displayName: contains,
              displayNameIsSpoiler: false,
            }),
          },
        },
      ],
    });
  }
  where.AND = and;
  return where;
}

export function readerPresenceWhere(sourceBookIds: readonly string[]): Prisma.CharacterWhereInput {
  return {
    OR: [
      { bookAppearances: { none: { book: SOFT_DELETE_SCOPE.active } } },
      {
        bookAppearances: {
          some: { book: SOFT_DELETE_SCOPE.active, bookId: { in: [...sourceBookIds] } },
        },
      },
    ],
  };
}

export function scopeAppearanceToReaderSources({
  extra,
  scope,
}: {
  extra: Prisma.BookCharacterWhereInput;
  scope: ReaderSourceScope;
}): Prisma.BookCharacterWhereInput {
  const inScope =
    scope.contextBookId === undefined
      ? inReaderSources(scope.sourceBookIds)
      : { bookId: scope.contextBookId };
  return { AND: [extra, inScope] };
}

export function scopeMembershipToReaderSources({
  extra,
  scope,
}: {
  extra: Prisma.CharacterGroupMembershipWhereInput;
  scope: ReaderSourceScope;
}): Prisma.CharacterGroupMembershipWhereInput {
  const bookInScope =
    scope.contextBookId === undefined
      ? { bookId: { in: [...scope.sourceBookIds] } }
      : { bookId: scope.contextBookId };
  return { AND: [extra, { OR: [{ bookId: null }, bookInScope] }] };
}

function aliasesInScope(scope: ReaderSourceScope): Prisma.CharacterAliasWhereInput {
  return scope.contextBookId === undefined
    ? aliasesInSources(scope.sourceBookIds)
    : { OR: [{ bookId: null }, { bookId: scope.contextBookId }] };
}

function aliasesInSources(sourceBookIds: readonly string[]): Prisma.CharacterAliasWhereInput {
  return { OR: [{ bookId: null }, { bookId: { in: [...sourceBookIds] } }] };
}

function buildHasSpoilerContentWhere({
  scope,
  scopeAppearance,
}: {
  scope: ReaderSourceScope;
  scopeAppearance: (extra: Prisma.BookCharacterWhereInput) => Prisma.BookCharacterWhereInput;
}): Prisma.CharacterWhereInput {
  return {
    OR: [
      { aliases: { some: { AND: [aliasesInScope(scope)], isSpoiler: true } } },
      { forms: { some: { isSpoiler: true } } },
      {
        bookAppearances: {
          some: scopeAppearance({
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
          }),
        },
      },
    ],
  };
}

function buildRosterWhere({
  bookId,
  characterIds,
  favoritesOnly,
  importance,
  povOnly,
  search,
  userId,
  visibility,
}: RosterFilter): Prisma.BookCharacterWhereInput {
  const where: Prisma.BookCharacterWhereInput = {
    bookId,
    character: favoritesOnly
      ? { ...characterRosterScope(userId), isFavorite: true }
      : characterRosterScope(userId),
    ...rosterVisibleCore(visibility),
  };

  if (characterIds !== undefined) {
    where.characterId = { in: characterIds };
  }

  if (importance.length > 0) {
    where.importance = { in: importance };
  }

  if (povOnly) {
    where.isPovCharacter = true;
  }

  if (search !== undefined) {
    const contains = { contains: escapeLikePattern(search), mode: "insensitive" } as const;
    where.OR = [
      { character: { name: contains } },
      { displayName: contains, displayNameIsSpoiler: false },
      {
        character: {
          aliases: {
            some: {
              isSpoiler: false,
              name: contains,
              OR: [{ bookId: null }, { bookId }],
            },
          },
        },
      },
    ];
  }

  return where;
}

function characterRosterScope(userId: string): Prisma.CharacterWhereInput {
  return { deletedAt: null, userId };
}

function inReaderSources(sourceBookIds: readonly string[]): Prisma.BookCharacterWhereInput {
  return { bookId: { in: [...sourceBookIds] } };
}

function rosterVisibleCore(
  visibility: RosterVisibility,
): Pick<Prisma.BookCharacterWhereInput, "id"> {
  if (visibility.kind === "outside_context_window") {
    return { id: { in: [] } };
  }
  return {};
}

function withImportanceRank(
  data: UpdateBookCharacterData,
): Prisma.BookCharacterUncheckedUpdateInput {
  if (data.importance === undefined) {
    return data;
  }
  return { ...data, importanceRank: bookCharacterImportanceRank(data.importance) };
}
