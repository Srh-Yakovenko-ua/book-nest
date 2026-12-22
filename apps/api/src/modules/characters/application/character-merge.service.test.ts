import { CHARACTER_MERGE_ERROR_CODES } from "@app/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TransactionRunner } from "../../../core/database/transaction-runner.js";
import type { MediaService } from "../../media/index.js";
import type {
  MergeRelationshipBookState,
  MergeRelationshipRow,
} from "../domain/character-relationship-merge.js";
import type { CharacterGroupsRepository } from "../infrastructure/character-groups.repository.js";
import type { CharacterMergeRepository } from "../infrastructure/character-merge.repository.js";
import type { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";
import type { CharactersRepository } from "../infrastructure/characters.repository.js";

import { ConflictError } from "../../../core/exceptions/errors.js";
import { Prisma } from "../../../generated/prisma/client.js";
import { CharacterMergeService } from "./character-merge.service.js";

const USER = "11111111-1111-1111-1111-111111111111";
const SURVIVOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LOSER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const THIRD = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

type PartyOverrides = { loser?: unknown; survivor?: unknown };

function adoption(
  overrides: Partial<MergeRelationshipRow> &
    Pick<MergeRelationshipRow, "id" | "sourceCharacterId" | "targetCharacterId">,
): MergeRelationshipRow {
  return {
    bookStates: [],
    category: "family",
    customType: null,
    directionality: "directed",
    isCanonical: false,
    sourceLabel: null,
    targetLabel: null,
    type: "adoptive_parent_of",
    ...overrides,
  };
}

function bookState(
  overrides: Partial<MergeRelationshipBookState> &
    Pick<MergeRelationshipBookState, "bookId" | "id">,
): MergeRelationshipBookState {
  return {
    description: null,
    endedAudioSeconds: null,
    endedChapter: null,
    endedPage: null,
    hideRelationshipAsSpoiler: false,
    introducedAudioSeconds: null,
    introducedChapter: null,
    introducedPage: null,
    isDescriptionSpoiler: false,
    isTypeSpoiler: false,
    status: "active",
    ...overrides,
  };
}

function createService(
  parties: PartyOverrides = { loser: party(LOSER, "media-loser"), survivor: party(SURVIVOR, null) },
  options: {
    loserRelationships?: MergeRelationshipRow[];
    remainingStateCount?: number;
    repointError?: unknown;
    survivorRelationships?: MergeRelationshipRow[];
  } = {},
): {
  acquireMembershipLock: ReturnType<typeof vi.fn>;
  acquireMergeLock: ReturnType<typeof vi.fn>;
  acquireRelationshipLock: ReturnType<typeof vi.fn>;
  deleteIfUnreferenced: ReturnType<typeof vi.fn>;
  deleteRelationshipBookStates: ReturnType<typeof vi.fn>;
  deleteRelationships: ReturnType<typeof vi.fn>;
  hardDeleteCharacter: ReturnType<typeof vi.fn>;
  repointRelationship: ReturnType<typeof vi.fn>;
  service: CharacterMergeService;
  transferRelationshipBookStates: ReturnType<typeof vi.fn>;
  writes: ReturnType<typeof vi.fn>[];
} {
  const findOwnedCharacterBare = vi.fn(({ characterId }: { characterId: string }) =>
    Promise.resolve(characterId === SURVIVOR ? parties.survivor : parties.loser),
  );
  const charactersRepository = { findOwnedCharacterBare } as unknown as CharactersRepository;

  const acquireMergeLock = vi.fn().mockResolvedValue(undefined);
  const hardDeleteCharacter = vi.fn().mockResolvedValue(1);
  const deleteBookCharacters = vi.fn().mockResolvedValue(undefined);
  const deleteRelationshipBookStates = vi.fn().mockResolvedValue(undefined);
  const deleteRelationships = vi.fn().mockResolvedValue(undefined);
  const reparentFacts = vi.fn().mockResolvedValue(0);
  const repointRelationship = vi.fn().mockResolvedValue(undefined);
  const transferRelationshipBookStates = vi
    .fn()
    .mockImplementation(({ stateIds }: { stateIds: string[] }) => Promise.resolve(stateIds.length));
  const mergeRepository = {
    acquireMergeLock,
    countHiddenLoserRecords: vi.fn().mockResolvedValue(0),
    countLoserTheories: vi.fn().mockResolvedValue(0),
    countRelationshipBookStates: vi.fn().mockResolvedValue(options.remainingStateCount ?? 0),
    deleteAliases: vi.fn().mockResolvedValue(undefined),
    deleteBookCharacters,
    deleteForms: vi.fn().mockResolvedValue(undefined),
    deleteMemberships: vi.fn().mockResolvedValue(undefined),
    deleteRelationshipBookStates,
    deleteRelationships,
    deleteTags: vi.fn().mockResolvedValue(undefined),
    findLoserAliases: vi.fn().mockResolvedValue([]),
    findLoserBookCharacters: vi.fn().mockResolvedValue([]),
    findLoserForms: vi.fn().mockResolvedValue([]),
    findLoserMemberships: vi.fn().mockResolvedValue([]),
    findLoserRelationships: vi.fn().mockResolvedValue(options.loserRelationships ?? []),
    findLoserTagIds: vi.fn().mockResolvedValue([]),
    findSurvivorAliasKeys: vi.fn().mockResolvedValue([]),
    findSurvivorAppearances: vi.fn().mockResolvedValue([]),
    findSurvivorFormKeys: vi.fn().mockResolvedValue([]),
    findSurvivorMembershipKeys: vi.fn().mockResolvedValue([]),
    findSurvivorRelationships: vi.fn().mockResolvedValue(options.survivorRelationships ?? []),
    findSurvivorTagIds: vi.fn().mockResolvedValue([]),
    hardDeleteCharacter,
    reparentFacts,
    reparentNoteLinks: vi.fn().mockResolvedValue(0),
    repointAliases: vi.fn().mockResolvedValue(undefined),
    repointBookCharacters: vi.fn(() =>
      options.repointError === undefined
        ? Promise.resolve(undefined)
        : Promise.reject(options.repointError),
    ),
    repointForms: vi.fn().mockResolvedValue(undefined),
    repointMemberships: vi.fn().mockResolvedValue(undefined),
    repointRelationship,
    repointTags: vi.fn().mockResolvedValue(undefined),
    repointTheories: vi.fn().mockResolvedValue(0),
    transferRelationshipBookStates,
  } as unknown as CharacterMergeRepository;

  const acquireRelationshipLock = vi.fn().mockResolvedValue(undefined);
  const relationshipsRepository = {
    acquireRelationshipLock,
    findLineageEdges: vi.fn().mockResolvedValue([]),
  } as unknown as CharacterRelationshipsRepository;

  const acquireMembershipLock = vi.fn().mockResolvedValue(undefined);
  const groupsRepository = { acquireMembershipLock } as unknown as CharacterGroupsRepository;

  const deleteIfUnreferenced = vi.fn().mockResolvedValue(undefined);
  const mediaService = { deleteIfUnreferenced } as unknown as MediaService;

  const transactionRunner = {
    run: (fn: (tx: unknown) => Promise<unknown>) => fn({}),
  } as unknown as TransactionRunner;

  const service = new CharacterMergeService(
    charactersRepository,
    mergeRepository,
    relationshipsRepository,
    groupsRepository,
    mediaService,
    transactionRunner,
  );
  return {
    acquireMembershipLock,
    acquireMergeLock,
    acquireRelationshipLock,
    deleteIfUnreferenced,
    deleteRelationshipBookStates,
    deleteRelationships,
    hardDeleteCharacter,
    repointRelationship,
    service,
    transferRelationshipBookStates,
    writes: [
      deleteBookCharacters,
      deleteRelationshipBookStates,
      deleteRelationships,
      hardDeleteCharacter,
      reparentFacts,
      repointRelationship,
      transferRelationshipBookStates,
    ],
  };
}

function party(id: string, avatarMediaId: null | string): unknown {
  return { avatarMediaId, id, name: id === SURVIVOR ? "Survivor" : "Loser" };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("CharacterMergeService.merge guards", () => {
  it("rejects merging a character into itself before any work", async () => {
    const { acquireMergeLock, service } = createService();
    await expect(
      service.merge({ characterId: SURVIVOR, otherId: SURVIVOR, userId: USER }),
    ).rejects.toMatchObject({ code: CHARACTER_MERGE_ERROR_CODES.sameCharacter });
    expect(acquireMergeLock).not.toHaveBeenCalled();
  });

  it("returns 404-style not found when the loser is missing", async () => {
    const { hardDeleteCharacter, service } = createService({
      loser: null,
      survivor: party(SURVIVOR, null),
    });
    await expect(
      service.merge({ characterId: SURVIVOR, otherId: LOSER, userId: USER }),
    ).rejects.toMatchObject({ code: CHARACTER_MERGE_ERROR_CODES.notFound });
    expect(hardDeleteCharacter).not.toHaveBeenCalled();
  });
});

describe("CharacterMergeService.merge orchestration", () => {
  it("takes the merge lock, deletes the loser, and cleans up its avatar media", async () => {
    const { acquireMergeLock, deleteIfUnreferenced, hardDeleteCharacter, service } =
      createService();

    const result = await service.merge({ characterId: SURVIVOR, otherId: LOSER, userId: USER });

    expect(acquireMergeLock).toHaveBeenCalledWith({ userId: USER }, expect.anything());
    expect(hardDeleteCharacter).toHaveBeenCalledWith(
      { characterId: LOSER, userId: USER },
      expect.anything(),
    );
    expect(deleteIfUnreferenced).toHaveBeenCalledWith({ id: "media-loser", userId: USER });
    expect(result.loserId).toBe(LOSER);
    expect(result.survivor).toEqual({ id: SURVIVOR, name: "Survivor" });
  });
});

describe("CharacterMergeService.merge concurrency", () => {
  it("maps a unique-constraint violation from the repoint path to a 409 conflict", async () => {
    const uniqueViolation = new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
      clientVersion: "7.0.0",
      code: "P2002",
    });
    const { hardDeleteCharacter, service } = createService(
      { loser: party(LOSER, "media-loser"), survivor: party(SURVIVOR, null) },
      { repointError: uniqueViolation },
    );

    await expect(
      service.merge({ characterId: SURVIVOR, otherId: LOSER, userId: USER }),
    ).rejects.toMatchObject({ code: CHARACTER_MERGE_ERROR_CODES.conflict });
    await expect(
      service.merge({ characterId: SURVIVOR, otherId: LOSER, userId: USER }),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(hardDeleteCharacter).not.toHaveBeenCalled();
  });
});

describe("CharacterMergeService.preview", () => {
  it("reports hidden records without mutating anything", async () => {
    const { hardDeleteCharacter, service } = createService();
    const preview = await service.preview({
      characterId: SURVIVOR,
      otherId: LOSER,
      userId: USER,
    });
    expect(preview.survivor).toEqual({ id: SURVIVOR, name: "Survivor" });
    expect(preview.loser).toEqual({ id: LOSER, name: "Loser" });
    expect(preview.hasHiddenRecords).toBe(false);
    expect(hardDeleteCharacter).not.toHaveBeenCalled();
  });
});

describe("CharacterMergeService.merge relationship safety", () => {
  const parties = { loser: party(LOSER, null), survivor: party(SURVIVOR, null) };
  const merge = { characterId: SURVIVOR, otherId: LOSER, userId: USER };
  const survivorAdoptsThird = adoption({
    bookStates: [bookState({ bookId: "book-1", id: "kept-state" })],
    id: "kept",
    sourceCharacterId: SURVIVOR,
    targetCharacterId: THIRD,
  });

  it.each<{ label: string; loserRelationship: MergeRelationshipRow }>([
    {
      label: "a relationship between the two characters",
      loserRelationship: adoption({
        id: "self",
        sourceCharacterId: LOSER,
        targetCharacterId: SURVIVOR,
      }),
    },
    {
      label: "two different states of one book",
      loserRelationship: adoption({
        bookStates: [bookState({ bookId: "book-1", id: "differs", status: "ended" })],
        id: "dup",
        sourceCharacterId: LOSER,
        targetCharacterId: THIRD,
      }),
    },
    {
      label: "a new warning that nobody confirmed",
      loserRelationship: adoption({
        id: "reverse",
        sourceCharacterId: THIRD,
        targetCharacterId: LOSER,
      }),
    },
  ])("refuses $label before any write", async ({ loserRelationship }) => {
    const { service, writes } = createService(parties, {
      loserRelationships: [loserRelationship],
      survivorRelationships: [survivorAdoptsThird],
    });

    await expect(service.merge(merge)).rejects.toMatchObject({
      code: CHARACTER_MERGE_ERROR_CODES.conflict,
    });
    for (const write of writes) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  it("refuses a new hard conflict before any write", async () => {
    const { service, writes } = createService(parties, {
      loserRelationships: [
        adoption({
          id: "reverse",
          sourceCharacterId: THIRD,
          targetCharacterId: LOSER,
          type: "biological_parent_of",
        }),
      ],
      survivorRelationships: [{ ...survivorAdoptsThird, type: "biological_parent_of" }],
    });

    await expect(service.merge(merge)).rejects.toMatchObject({
      code: CHARACTER_MERGE_ERROR_CODES.conflict,
    });
    for (const write of writes) {
      expect(write).not.toHaveBeenCalled();
    }
  });

  it("transfers the states of a duplicate before it deletes the duplicate", async () => {
    const {
      deleteRelationshipBookStates,
      deleteRelationships,
      service,
      transferRelationshipBookStates,
    } = createService(parties, {
      loserRelationships: [
        adoption({
          bookStates: [
            bookState({ bookId: "book-1", id: "same" }),
            bookState({ bookId: "book-2", id: "other" }),
          ],
          id: "dup",
          sourceCharacterId: LOSER,
          targetCharacterId: THIRD,
        }),
      ],
      survivorRelationships: [survivorAdoptsThird],
    });

    const result = await service.merge(merge);

    expect(transferRelationshipBookStates).toHaveBeenCalledWith(
      { stateIds: ["other"], toRelationshipId: "kept" },
      expect.anything(),
    );
    expect(deleteRelationshipBookStates).toHaveBeenCalledWith({ ids: ["same"] }, expect.anything());
    expect(deleteRelationships).toHaveBeenCalledWith({ ids: ["dup"] }, expect.anything());
    expect(Math.max(...transferRelationshipBookStates.mock.invocationCallOrder)).toBeLessThan(
      Math.min(...deleteRelationships.mock.invocationCallOrder),
    );
    expect(result.counts.relationships).toEqual({ dropped: 1, moved: 0 });
  });

  it("copies a label to the kept relationship before it deletes the duplicate", async () => {
    const { deleteRelationships, repointRelationship, service } = createService(parties, {
      loserRelationships: [
        adoption({
          id: "dup",
          sourceCharacterId: LOSER,
          sourceLabel: "foster mother",
          targetCharacterId: THIRD,
        }),
      ],
      survivorRelationships: [survivorAdoptsThird],
    });

    await service.merge(merge);

    expect(repointRelationship).toHaveBeenCalledTimes(1);
    expect(repointRelationship).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "kept",
        sourceCharacterId: SURVIVOR,
        sourceLabel: "foster mother",
        targetCharacterId: THIRD,
        targetLabel: null,
      }),
      expect.anything(),
    );
    expect(Math.max(...repointRelationship.mock.invocationCallOrder)).toBeLessThan(
      Math.min(...deleteRelationships.mock.invocationCallOrder),
    );
  });

  it("aborts instead of cascading when a dropped relationship still has a state", async () => {
    const { deleteRelationships, hardDeleteCharacter, service } = createService(parties, {
      loserRelationships: [
        adoption({ id: "dup", sourceCharacterId: LOSER, targetCharacterId: THIRD }),
      ],
      remainingStateCount: 1,
      survivorRelationships: [survivorAdoptsThird],
    });

    await expect(service.merge(merge)).rejects.toMatchObject({
      code: CHARACTER_MERGE_ERROR_CODES.conflict,
    });
    expect(deleteRelationships).not.toHaveBeenCalled();
    expect(hardDeleteCharacter).not.toHaveBeenCalled();
  });

  it("keeps the preview available for a merge that would be refused", async () => {
    const { service } = createService(parties, {
      loserRelationships: [
        adoption({ id: "self", sourceCharacterId: LOSER, targetCharacterId: SURVIVOR }),
      ],
    });

    const preview = await service.preview(merge);

    expect(preview.counts.relationships).toEqual({ dropped: 1, moved: 0 });
  });
});
