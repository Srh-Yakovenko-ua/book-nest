import type {
  CreateCharacterRelationship,
  InitialRelationshipBookState,
  RelationshipDuplicateCandidate,
  UpdateCharacterRelationship,
} from "@app/shared";

import {
  CHARACTER_RELATIONSHIP_ERROR_CODES,
  InitialRelationshipBookStateSchema,
} from "@app/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  RelationshipDetailsRow,
  RelationshipLineageEdge,
  RelationshipPairRuleRow,
} from "../infrastructure/character-relationships.repository.js";
import type { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";
import type { RelationshipCustomTypesRepository } from "../infrastructure/relationship-custom-types.repository.js";
import type { RelationshipRoleSuggestionsRepository } from "../infrastructure/relationship-role-suggestions.repository.js";

import { TransactionRunner } from "../../../core/database/transaction-runner.js";
import { BadRequestError, NotFoundError } from "../../../core/exceptions/errors.js";
import {
  buildLineageLockKey,
  buildRelationshipLockKey,
  buildRelationshipPairLockKey,
} from "../domain/character-relationship-graph.js";
import { CharacterAccessAsserter } from "./character-access.asserter.js";
import { CharacterRelationshipsService } from "./character-relationships.service.js";
import { RelationshipContextService } from "./relationship-context.service.js";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAROL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const REL_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const BOOK_1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const BOOK_2 = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const TX = { transaction: "stub" };

type BookLink = { bookId: string; characterId: string };

type Config = {
  bookLinks?: BookLink[];
  duplicates?: RelationshipDuplicateCandidate[];
  existing?: ExistingEdge;
  lineageEdges?: RelationshipLineageEdge[];
  ownedCharacters?: number;
  pairRelationships?: RelationshipPairRuleRow[];
};

type ExistingEdge = {
  category: string;
  customType: null | string;
  directionality: string;
  id: string;
  sourceCharacterId: string;
  sourceLabel: null | string;
  targetCharacterId: string;
  targetLabel: null | string;
  type: string;
};

function baseInput(
  overrides: Partial<CreateCharacterRelationship> = {},
): CreateCharacterRelationship {
  return {
    category: "social",
    confirmWarnings: false,
    customType: undefined,
    directionality: "symmetric",
    initialBookStates: [],
    isCanonical: false,
    sourceCharacterId: ALICE,
    sourceLabel: undefined,
    targetCharacterId: BOB,
    targetLabel: undefined,
    type: "friend_of",
    ...overrides,
  };
}

function bookState(bookId: string): InitialRelationshipBookState {
  return InitialRelationshipBookStateSchema.parse({ bookId });
}

function createService(config: Config = {}): {
  acquireRelationshipLock: ReturnType<typeof vi.fn>;
  assertCharactersLinkedToBooks: ReturnType<typeof vi.fn>;
  createBookStates: ReturnType<typeof vi.fn>;
  createRelationship: ReturnType<typeof vi.fn>;
  findDuplicateCandidates: ReturnType<typeof vi.fn>;
  findLineageEdges: ReturnType<typeof vi.fn>;
  findOwnedRelationshipBare: ReturnType<typeof vi.fn>;
  findPairRelationships: ReturnType<typeof vi.fn>;
  service: CharacterRelationshipsService;
  updateRelationship: ReturnType<typeof vi.fn>;
  upsertRoleSuggestionUsage: ReturnType<typeof vi.fn>;
  upsertUsage: ReturnType<typeof vi.fn>;
} {
  const acquireRelationshipLock = vi.fn().mockResolvedValue(undefined);
  const countOwnedCharacters = vi.fn().mockResolvedValue(config.ownedCharacters ?? 2);
  const findDuplicateCandidates = vi.fn().mockResolvedValue(config.duplicates ?? []);
  const findPairRelationships = vi.fn().mockResolvedValue(config.pairRelationships ?? []);
  const findLineageEdges = vi.fn().mockResolvedValue(config.lineageEdges ?? []);
  const createRelationship = vi.fn().mockResolvedValue({ id: REL_ID });
  const createBookStates = vi.fn().mockResolvedValue(undefined);
  const updateRelationship = vi.fn().mockResolvedValue({ id: REL_ID });
  const findOwnedRelationshipBare = vi.fn().mockResolvedValue(
    config.existing ??
      customEdge({
        category: "social",
        customType: null,
        directionality: "symmetric",
        type: "friend_of",
      }),
  );
  const assertCharactersLinkedToBooks = vi
    .fn()
    .mockImplementation(
      ({
        bookIds,
        characterIds,
        invalidCode,
      }: {
        bookIds: string[];
        characterIds: string[];
        invalidCode: string;
      }) =>
        hasEveryBookLink({ bookIds, characterIds, links: config.bookLinks })
          ? Promise.resolve()
          : Promise.reject(
              new BadRequestError("Every character must appear in the selected book", {
                code: invalidCode,
              }),
            ),
    );
  const upsertUsage = vi.fn().mockResolvedValue(undefined);
  const upsertRoleSuggestionUsage = vi.fn().mockResolvedValue(undefined);

  const relationshipsRepository = {
    acquireRelationshipLock,
    createBookStates,
    createRelationship,
    findDuplicateCandidates,
    findLineageEdges,
    findOwnedRelationshipBare,
    findPairRelationships,
    updateRelationship,
  } as unknown as CharacterRelationshipsRepository;
  const accessAsserter = {
    assertBookOwned: vi.fn().mockResolvedValue(undefined),
    assertCharactersLinkedToBooks,
    assertCharactersOwned: async ({ characterIds }: { characterIds: string[] }) => {
      const owned = await countOwnedCharacters();
      if (owned !== new Set(characterIds).size) {
        throw new NotFoundError("Character not found", {
          code: CHARACTER_RELATIONSHIP_ERROR_CODES.characterNotFound,
        });
      }
    },
    guardAgainstMerge: vi.fn().mockResolvedValue(undefined),
  } as unknown as CharacterAccessAsserter;
  const contextService = {
    loadDetails: vi.fn().mockResolvedValue(makeDetailsRow()),
  } as unknown as RelationshipContextService;
  const transactionRunner = {
    run: (fn: (tx: unknown) => Promise<unknown>) => fn(TX),
  } as unknown as TransactionRunner;
  const customTypesRepository = {
    upsertUsage,
  } as unknown as RelationshipCustomTypesRepository;
  const roleSuggestionsRepository = {
    upsertUsage: upsertRoleSuggestionUsage,
  } as unknown as RelationshipRoleSuggestionsRepository;

  const service = new CharacterRelationshipsService(
    relationshipsRepository,
    accessAsserter,
    contextService,
    transactionRunner,
    customTypesRepository,
    roleSuggestionsRepository,
  );
  return {
    acquireRelationshipLock,
    assertCharactersLinkedToBooks,
    createBookStates,
    createRelationship,
    findDuplicateCandidates,
    findLineageEdges,
    findOwnedRelationshipBare,
    findPairRelationships,
    service,
    updateRelationship,
    upsertRoleSuggestionUsage,
    upsertUsage,
  };
}

function customEdge(overrides: Partial<ExistingEdge> = {}): ExistingEdge {
  return {
    category: "custom",
    customType: "Побратими",
    directionality: "directed",
    id: REL_ID,
    sourceCharacterId: ALICE,
    sourceLabel: null,
    targetCharacterId: BOB,
    targetLabel: null,
    type: "custom",
    ...overrides,
  };
}

function hasEveryBookLink({
  bookIds,
  characterIds,
  links,
}: {
  bookIds: string[];
  characterIds: string[];
  links: BookLink[] | undefined;
}): boolean {
  if (links === undefined) {
    return true;
  }
  const linked = new Set(links.map((link) => `${link.bookId}:${link.characterId}`));
  return bookIds.every((bookId) =>
    characterIds.every((characterId) => linked.has(`${bookId}:${characterId}`)),
  );
}

function makeDetailsRow(overrides: Partial<RelationshipDetailsRow> = {}): RelationshipDetailsRow {
  return {
    bookStates: [],
    category: "social",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    customType: null,
    directionality: "symmetric",
    id: REL_ID,
    isCanonical: false,
    sourceCharacter: { name: "Alice" },
    sourceCharacterId: ALICE,
    sourceLabel: null,
    targetCharacter: { name: "Bob" },
    targetCharacterId: BOB,
    targetLabel: null,
    type: "friend_of",
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  } as RelationshipDetailsRow;
}

function pairRelationship({
  bookStates = [{ isTypeSpoiler: false }],
  id,
  sourceCharacterId = ALICE,
  targetCharacterId = BOB,
  type,
}: Partial<RelationshipPairRuleRow> & { id: string; type: string }): RelationshipPairRuleRow {
  return { bookStates, id, sourceCharacterId, targetCharacterId, type };
}

function patchInput(overrides: Partial<UpdateCharacterRelationship>): UpdateCharacterRelationship {
  return { confirmWarnings: false, ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("CharacterRelationshipsService create validation", () => {
  it("rejects a self relationship before any write", async () => {
    const { createRelationship, service } = createService();

    await expect(
      service.create({ input: baseInput({ targetCharacterId: ALICE }), userId: USER_ID }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.selfReference });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("rejects a directionality that mismatches the catalog", async () => {
    const { createRelationship, service } = createService();

    await expect(
      service.create({
        input: baseInput({ directionality: "directed", type: "friend_of" }),
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.directionMismatch });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("rejects a duplicate non-custom edge", async () => {
    const { createRelationship, service } = createService({
      duplicates: [
        {
          customType: null,
          directionality: "symmetric",
          id: "existing",
          sourceCharacterId: ALICE,
          targetCharacterId: BOB,
          type: "friend_of",
        },
      ],
    });

    await expect(service.create({ input: baseInput(), userId: USER_ID })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate,
    });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("rejects when an endpoint character is not owned", async () => {
    const { createRelationship, service } = createService({ ownedCharacters: 1 });

    await expect(service.create({ input: baseInput(), userId: USER_ID })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.characterNotFound,
    });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("stores a symmetric edge in canonical endpoint order", async () => {
    const { createRelationship, service } = createService();

    await service.create({
      input: baseInput({ sourceCharacterId: BOB, targetCharacterId: ALICE }),
      userId: USER_ID,
    });

    expect(createRelationship).toHaveBeenCalledWith(
      expect.objectContaining({ sourceCharacterId: ALICE, targetCharacterId: BOB }),
      expect.anything(),
    );
  });
});

describe("CharacterRelationshipsService pair rules on create", () => {
  const aliceParentOfBob = baseInput({
    category: "family",
    directionality: "directed",
    type: "biological_parent_of",
  });
  const aliceAdoptsBob = baseInput({
    category: "family",
    directionality: "directed",
    type: "adoptive_parent_of",
  });
  const bobParentOfAlice = pairRelationship({
    id: "bob-parent-of-alice",
    sourceCharacterId: BOB,
    targetCharacterId: ALICE,
    type: "biological_parent_of",
  });
  const bobAdoptsAlice = pairRelationship({
    id: "bob-adopts-alice",
    sourceCharacterId: BOB,
    targetCharacterId: ALICE,
    type: "adoptive_parent_of",
  });
  const lineageThroughCarol: RelationshipLineageEdge[] = [
    { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "biological_parent_of" },
    { sourceCharacterId: CAROL, targetCharacterId: ALICE, type: "biological_parent_of" },
  ];
  const halfSiblings = pairRelationship({ id: "half-siblings", type: "half_sibling_of" });

  it("refuses a block with relationship_rule_conflict and writes nothing", async () => {
    const { createBookStates, createRelationship, service } = createService({
      pairRelationships: [bobParentOfAlice],
    });

    await expect(
      service.create({
        input: { ...aliceParentOfBob, initialBookStates: [bookState(BOOK_1)] },
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleConflict,
      details: {
        findings: [
          {
            relationshipId: "bob-parent-of-alice",
            rule: "mutual_biological_parent",
            severity: "block",
          },
        ],
      },
    });
    expect(createRelationship).not.toHaveBeenCalled();
    expect(createBookStates).not.toHaveBeenCalled();
  });

  it("refuses a block even when warnings are confirmed", async () => {
    const { createRelationship, service } = createService({
      pairRelationships: [bobParentOfAlice],
    });

    await expect(
      service.create({ input: { ...aliceParentOfBob, confirmWarnings: true }, userId: USER_ID }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleConflict });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("reports a duplicate before any pair rule", async () => {
    const { service } = createService({
      duplicates: [
        {
          customType: null,
          directionality: "directed",
          id: "same-parent",
          sourceCharacterId: ALICE,
          targetCharacterId: BOB,
          type: "biological_parent_of",
        },
      ],
      pairRelationships: [bobParentOfAlice],
    });

    await expect(
      service.create({ input: aliceParentOfBob, userId: USER_ID }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate });
  });

  it("asks to confirm a warning with relationship_rule_warning and writes nothing", async () => {
    const { createRelationship, service } = createService({ pairRelationships: [bobAdoptsAlice] });

    await expect(service.create({ input: aliceAdoptsBob, userId: USER_ID })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning,
      details: {
        findings: [
          { relationshipId: "bob-adopts-alice", rule: "mutual_parenthood", severity: "warning" },
        ],
      },
    });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("creates the relationship when the same warning is confirmed", async () => {
    const { createRelationship, service } = createService({ pairRelationships: [bobAdoptsAlice] });

    await service.create({
      input: { ...aliceAdoptsBob, confirmWarnings: true },
      userId: USER_ID,
    });

    expect(createRelationship).toHaveBeenCalledTimes(1);
  });

  it("returns a pair warning and a lineage cycle together in one response", async () => {
    const { createRelationship, service } = createService({
      lineageEdges: lineageThroughCarol,
      pairRelationships: [halfSiblings],
    });

    const failure: unknown = await service
      .create({ input: aliceParentOfBob, userId: USER_ID })
      .catch((error: unknown) => error);

    expect(failure).toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning,
      details: {
        findings: expect.arrayContaining([
          {
            relationshipId: "half-siblings",
            rule: "lineage_and_half_sibling",
            severity: "warning",
          },
          { relationshipId: null, rule: "lineage_cycle", severity: "warning" },
        ]),
      },
    });
    expect(failure).toHaveProperty("details.findings.length", 2);
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("saves a pair warning and a lineage cycle with one confirmation", async () => {
    const { createRelationship, service } = createService({
      lineageEdges: lineageThroughCarol,
      pairRelationships: [halfSiblings],
    });

    await service.create({
      input: { ...aliceParentOfBob, confirmWarnings: true },
      userId: USER_ID,
    });

    expect(createRelationship).toHaveBeenCalledTimes(1);
  });

  it("saves without confirmation when the pair has only info findings", async () => {
    const { createRelationship, service } = createService({
      pairRelationships: [pairRelationship({ id: "best-friends", type: "best_friend_of" })],
    });

    await service.create({ input: baseInput({ type: "friend_of" }), userId: USER_ID });

    expect(createRelationship).toHaveBeenCalledTimes(1);
  });

  it("leaves info findings out of a warning response", async () => {
    const { service } = createService({
      pairRelationships: [
        pairRelationship({ id: "twins", type: "twin_of" }),
        pairRelationship({ id: "step-siblings", type: "step_sibling_of" }),
      ],
    });

    await expect(
      service.create({
        input: baseInput({ category: "family", type: "sibling_of" }),
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning,
      details: {
        findings: [
          { relationshipId: "step-siblings", rule: "blood_and_step_sibling", severity: "warning" },
        ],
      },
    });
  });

  it("hides the rule of a related relationship whose type is a spoiler in any of its books", async () => {
    const { service } = createService({
      pairRelationships: [
        pairRelationship({
          bookStates: [{ isTypeSpoiler: false }, { isTypeSpoiler: true }],
          id: "hidden-adoption",
          sourceCharacterId: BOB,
          targetCharacterId: ALICE,
          type: "adoptive_parent_of",
        }),
      ],
    });

    await expect(service.create({ input: aliceAdoptsBob, userId: USER_ID })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning,
      details: {
        findings: [{ relationshipId: "hidden-adoption", rule: null, severity: "warning" }],
      },
    });
  });

  it("still blocks on a type-spoiler relationship without naming the rule", async () => {
    const { createRelationship, service } = createService({
      pairRelationships: [{ ...bobParentOfAlice, bookStates: [{ isTypeSpoiler: true }] }],
    });

    await expect(
      service.create({ input: aliceParentOfBob, userId: USER_ID }),
    ).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleConflict,
      details: {
        findings: [{ relationshipId: "bob-parent-of-alice", rule: null, severity: "block" }],
      },
    });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("loads the pair and the lineage edges through the transaction client", async () => {
    const { findLineageEdges, findPairRelationships, service } = createService();

    await service.create({ input: aliceParentOfBob, userId: USER_ID });

    expect(findPairRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ firstCharacterId: ALICE, secondCharacterId: BOB, userId: USER_ID }),
      TX,
    );
    expect(findLineageEdges).toHaveBeenCalledWith(
      expect.objectContaining({
        types: expect.arrayContaining([
          "biological_parent_of",
          "biological_child_of",
          "ancestor_of",
          "descendant_of",
        ]),
        userId: USER_ID,
      }),
      TX,
    );
  });
});

describe("CharacterRelationshipsService pair rules on update", () => {
  const storedFriendship = customEdge({
    category: "social",
    customType: null,
    directionality: "symmetric",
    type: "friend_of",
  });
  const storedParent = customEdge({
    category: "family",
    customType: null,
    directionality: "directed",
    type: "biological_parent_of",
  });
  const bobParentOfAlice = pairRelationship({
    id: "bob-parent-of-alice",
    sourceCharacterId: BOB,
    targetCharacterId: ALICE,
    type: "biological_parent_of",
  });
  const bobAdoptsAlice = pairRelationship({
    id: "bob-adopts-alice",
    sourceCharacterId: BOB,
    targetCharacterId: ALICE,
    type: "adoptive_parent_of",
  });

  it("refuses a type change into a blocked combination and writes nothing", async () => {
    const { service, updateRelationship } = createService({
      existing: storedFriendship,
      pairRelationships: [bobParentOfAlice],
    });

    await expect(
      service.update({
        input: patchInput({ category: "family", type: "biological_parent_of" }),
        relationshipId: REL_ID,
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleConflict,
      details: {
        findings: [
          {
            relationshipId: "bob-parent-of-alice",
            rule: "mutual_biological_parent",
            severity: "block",
          },
        ],
      },
    });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("asks to confirm a type change into a warned combination", async () => {
    const { service, updateRelationship } = createService({
      existing: storedFriendship,
      pairRelationships: [bobAdoptsAlice],
    });

    await expect(
      service.update({
        input: patchInput({ category: "family", type: "adoptive_parent_of" }),
        relationshipId: REL_ID,
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning,
      details: {
        findings: [
          { relationshipId: "bob-adopts-alice", rule: "mutual_parenthood", severity: "warning" },
        ],
      },
    });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("saves a confirmed type change into a warned combination", async () => {
    const { service, updateRelationship } = createService({
      existing: storedFriendship,
      pairRelationships: [bobAdoptsAlice],
    });

    await service.update({
      input: patchInput({ category: "family", confirmWarnings: true, type: "adoptive_parent_of" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(updateRelationship).toHaveBeenCalledTimes(1);
  });

  it("leaves the edited relationship out of the pair and lineage lookups", async () => {
    const { findLineageEdges, findPairRelationships, service } = createService({
      existing: storedFriendship,
    });

    await service.update({
      input: patchInput({ category: "family", type: "biological_parent_of" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(findPairRelationships).toHaveBeenCalledWith(
      {
        excludeRelationshipId: REL_ID,
        firstCharacterId: ALICE,
        secondCharacterId: BOB,
        userId: USER_ID,
      },
      TX,
    );
    expect(findLineageEdges).toHaveBeenCalledWith(
      expect.objectContaining({ excludeRelationshipId: REL_ID, userId: USER_ID }),
      TX,
    );
  });

  it.each<{ label: string; patch: Partial<UpdateCharacterRelationship> }>([
    { label: "a role label", patch: { sourceLabel: "Mother" } },
    { label: "the canonical flag", patch: { isCanonical: true } },
    {
      label: "the same type sent again",
      patch: { category: "family", type: "biological_parent_of" },
    },
  ])(
    "saves an edit of $label on a stored relationship that already breaks a rule",
    async ({ patch }) => {
      const { service, updateRelationship } = createService({
        existing: storedParent,
        pairRelationships: [bobParentOfAlice],
      });

      await service.update({ input: patchInput(patch), relationshipId: REL_ID, userId: USER_ID });

      expect(updateRelationship).toHaveBeenCalledTimes(1);
    },
  );
});

describe("CharacterRelationshipsService update", () => {
  it("updates the semantic edge without deleting book states", async () => {
    const { createBookStates, service, updateRelationship } = createService();

    await service.update({
      input: {
        category: "conflict",
        confirmWarnings: false,
        sourceLabel: undefined,
        targetLabel: undefined,
        type: "enemy_of",
      },
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(updateRelationship).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ category: "conflict", type: "enemy_of" }),
      }),
      expect.anything(),
    );
    expect(createBookStates).not.toHaveBeenCalled();
  });
});

describe("CharacterRelationshipsService create book membership", () => {
  it("R56 rejects with bookContextInvalid and writes nothing when one endpoint is missing from the state's book", async () => {
    const { createBookStates, createRelationship, service, upsertUsage } = createService({
      bookLinks: [{ bookId: BOOK_1, characterId: ALICE }],
    });

    await expect(
      service.create({
        input: baseInput({
          category: "custom",
          customType: "Побратими",
          initialBookStates: [bookState(BOOK_1)],
          type: "custom",
        }),
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.bookContextInvalid });
    expect(createRelationship).not.toHaveBeenCalled();
    expect(createBookStates).not.toHaveBeenCalled();
    expect(upsertUsage).not.toHaveBeenCalled();
  });

  it("R56 checks every initial state's book, not only the first", async () => {
    const { createRelationship, service } = createService({
      bookLinks: [
        { bookId: BOOK_1, characterId: ALICE },
        { bookId: BOOK_1, characterId: BOB },
        { bookId: BOOK_2, characterId: ALICE },
      ],
    });

    await expect(
      service.create({
        input: baseInput({ initialBookStates: [bookState(BOOK_1), bookState(BOOK_2)] }),
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.bookContextInvalid });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("checks ownership before membership, so a foreign endpoint stays a not-found", async () => {
    const { service } = createService({ bookLinks: [], ownedCharacters: 1 });

    await expect(
      service.create({
        input: baseInput({ initialBookStates: [bookState(BOOK_1)] }),
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.characterNotFound });
  });

  it("checks both stored endpoints inside the create transaction", async () => {
    const { assertCharactersLinkedToBooks, service } = createService({
      bookLinks: [
        { bookId: BOOK_1, characterId: ALICE },
        { bookId: BOOK_1, characterId: BOB },
      ],
    });

    await service.create({
      input: baseInput({
        initialBookStates: [bookState(BOOK_1)],
        sourceCharacterId: BOB,
        targetCharacterId: ALICE,
      }),
      userId: USER_ID,
    });

    expect(assertCharactersLinkedToBooks).toHaveBeenCalledWith(
      expect.objectContaining({
        bookIds: [BOOK_1],
        characterIds: expect.arrayContaining([ALICE, BOB]),
        invalidCode: CHARACTER_RELATIONSHIP_ERROR_CODES.bookContextInvalid,
      }),
      TX,
    );
  });

  it("keeps an empty initialBookStates valid without any book link", async () => {
    const { createRelationship, service } = createService({ bookLinks: [] });

    await service.create({ input: baseInput({ initialBookStates: [] }), userId: USER_ID });

    expect(createRelationship).toHaveBeenCalledTimes(1);
  });
});

describe("CharacterRelationshipsService custom type dictionary on create", () => {
  it("T01 upserts the custom name once with its normalized key and directionality in the create transaction", async () => {
    const { service, upsertUsage } = createService();

    await service.create({
      input: baseInput({
        category: "custom",
        customType: "Старі Друзі",
        directionality: "directed",
        type: "custom",
      }),
      userId: USER_ID,
    });

    expect(upsertUsage).toHaveBeenCalledTimes(1);
    expect(upsertUsage).toHaveBeenCalledWith(
      {
        directionality: "directed",
        name: "Старі Друзі",
        normalizedName: "старі друзі",
        usedAt: expect.any(Date),
        userId: USER_ID,
      },
      TX,
    );
  });

  it("T08 folds case and inner whitespace into one normalized key", async () => {
    const { service, upsertUsage } = createService();

    await service.create({
      input: baseInput({
        category: "custom",
        customType: "  Старі   ДРУЗІ  ",
        directionality: "symmetric",
        type: "custom",
      }),
      userId: USER_ID,
    });

    expect(upsertUsage).toHaveBeenCalledWith(
      expect.objectContaining({ directionality: "symmetric", normalizedName: "старі друзі" }),
      TX,
    );
  });

  it("T02 leaves the dictionary alone for a standard type", async () => {
    const { service, upsertUsage } = createService();

    await service.create({ input: baseInput(), userId: USER_ID });

    expect(upsertUsage).not.toHaveBeenCalled();
  });

  it("T10 writes no dictionary entry when the custom edge is a duplicate", async () => {
    const { service, upsertUsage } = createService({
      duplicates: [
        {
          customType: "побратими",
          directionality: "symmetric",
          id: "existing",
          sourceCharacterId: ALICE,
          targetCharacterId: BOB,
          type: "custom",
        },
      ],
    });

    await expect(
      service.create({
        input: baseInput({ category: "custom", customType: "Побратими", type: "custom" }),
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate });
    expect(upsertUsage).not.toHaveBeenCalled();
  });
});

describe("CharacterRelationshipsService custom type dictionary on patch", () => {
  it("records the name with the edge's fixed directionality when a standard edge switches to custom", async () => {
    const { service, upsertUsage } = createService({
      existing: customEdge({
        category: "social",
        customType: null,
        directionality: "symmetric",
        type: "friend_of",
      }),
    });

    await service.update({
      input: patchInput({ category: "custom", customType: "Побратими", type: "custom" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertUsage).toHaveBeenCalledWith(
      expect.objectContaining({
        directionality: "symmetric",
        normalizedName: "побратими",
        userId: USER_ID,
      }),
      TX,
    );
  });

  it("records the new name when a custom edge is renamed", async () => {
    const { service, upsertUsage } = createService({ existing: customEdge() });

    await service.update({
      input: patchInput({ customType: "Названі брати" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertUsage).toHaveBeenCalledWith(
      expect.objectContaining({ directionality: "directed", normalizedName: "названі брати" }),
      TX,
    );
  });

  it("leaves the dictionary alone when the same custom name is sent again", async () => {
    const { service, upsertUsage } = createService({ existing: customEdge() });

    await service.update({
      input: patchInput({ customType: "Побратими" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertUsage).not.toHaveBeenCalled();
  });

  it("leaves the dictionary alone on an unrelated patch of a custom edge", async () => {
    const { service, upsertUsage } = createService({ existing: customEdge() });

    await service.update({
      input: patchInput({ isCanonical: true }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertUsage).not.toHaveBeenCalled();
  });

  it("leaves the dictionary alone when a custom edge switches to a standard type", async () => {
    const { service, upsertUsage } = createService({
      existing: customEdge({ directionality: "symmetric" }),
    });

    await service.update({
      input: patchInput({ category: "social", type: "friend_of" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertUsage).not.toHaveBeenCalled();
  });
});

describe("CharacterRelationshipsService role suggestions", () => {
  it("E02 upserts each newly sent role in the patch transaction, ordered by normalized key", async () => {
    const { service, upsertRoleSuggestionUsage } = createService({ existing: customEdge() });

    await service.update({
      input: patchInput({ sourceLabel: "Young  Apprentice", targetLabel: "Mentor" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertRoleSuggestionUsage).toHaveBeenCalledTimes(2);
    expect(upsertRoleSuggestionUsage).toHaveBeenNthCalledWith(
      1,
      { label: "Mentor", normalizedLabel: "mentor", usedAt: expect.any(Date), userId: USER_ID },
      TX,
    );
    expect(upsertRoleSuggestionUsage).toHaveBeenNthCalledWith(
      2,
      {
        label: "Young Apprentice",
        normalizedLabel: "young apprentice",
        usedAt: expect.any(Date),
        userId: USER_ID,
      },
      TX,
    );
  });

  it("E02 upserts only the side whose role changed", async () => {
    const { service, upsertRoleSuggestionUsage } = createService({
      existing: customEdge({ sourceLabel: "Mentor", targetLabel: "Pupil" }),
    });

    await service.update({
      input: patchInput({ sourceLabel: "Mentor", targetLabel: "Squire" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertRoleSuggestionUsage).toHaveBeenCalledTimes(1);
    expect(upsertRoleSuggestionUsage).toHaveBeenCalledWith(
      expect.objectContaining({ label: "Squire", normalizedLabel: "squire" }),
      TX,
    );
  });

  it("E03 upserts nothing when a patch clears both roles", async () => {
    const { service, upsertRoleSuggestionUsage } = createService({
      existing: customEdge({ sourceLabel: "Mentor", targetLabel: "Pupil" }),
    });

    await service.update({
      input: patchInput({ sourceLabel: null, targetLabel: "" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertRoleSuggestionUsage).not.toHaveBeenCalled();
  });

  it("upserts nothing on an unrelated patch of an edge that has roles", async () => {
    const { service, upsertRoleSuggestionUsage } = createService({
      existing: customEdge({ sourceLabel: "Mentor", targetLabel: "Pupil" }),
    });

    await service.update({
      input: patchInput({ isCanonical: true }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(upsertRoleSuggestionUsage).not.toHaveBeenCalled();
  });

  it("E09 upserts no role when the patch is rejected as a duplicate", async () => {
    const { service, upsertRoleSuggestionUsage } = createService({
      duplicates: [
        {
          customType: "sworn kin",
          directionality: "directed",
          id: "other-edge",
          sourceCharacterId: ALICE,
          targetCharacterId: BOB,
          type: "custom",
        },
      ],
      existing: customEdge(),
    });

    await expect(
      service.update({
        input: patchInput({ customType: "Sworn kin", sourceLabel: "Mentor" }),
        relationshipId: REL_ID,
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate });
    expect(upsertRoleSuggestionUsage).not.toHaveBeenCalled();
  });

  it("writes no role suggestion when a relationship is created with roles", async () => {
    const { service, upsertRoleSuggestionUsage } = createService();

    await service.create({
      input: baseInput({ sourceLabel: "Mentor", targetLabel: "Pupil" }),
      userId: USER_ID,
    });

    expect(upsertRoleSuggestionUsage).not.toHaveBeenCalled();
  });
});

describe("CharacterRelationshipsService duplicate rule on create", () => {
  const mentorInput = baseInput({
    category: "mentorship",
    directionality: "directed",
    sourceCharacterId: BOB,
    targetCharacterId: ALICE,
    type: "mentor_of",
  });

  it("looks up a symmetric edge by its canonical pair and its own type inside the transaction", async () => {
    const { findDuplicateCandidates, service } = createService();

    await service.create({
      input: baseInput({ sourceCharacterId: BOB, targetCharacterId: ALICE }),
      userId: USER_ID,
    });

    expect(findDuplicateCandidates).toHaveBeenCalledWith(
      { firstCharacterId: ALICE, secondCharacterId: BOB, types: ["friend_of"], userId: USER_ID },
      TX,
    );
  });

  it("looks up a directed type together with its inverse in the stored direction", async () => {
    const { findDuplicateCandidates, service } = createService();

    await service.create({ input: mentorInput, userId: USER_ID });

    expect(findDuplicateCandidates).toHaveBeenCalledWith(
      {
        firstCharacterId: BOB,
        secondCharacterId: ALICE,
        types: ["mentor_of", "pupil_of"],
        userId: USER_ID,
      },
      TX,
    );
  });

  it("rejects a directed edge whose inverse already exists in the opposite direction", async () => {
    const { createRelationship, service } = createService({
      duplicates: [
        {
          customType: null,
          directionality: "directed",
          id: "existing",
          sourceCharacterId: ALICE,
          targetCharacterId: BOB,
          type: "pupil_of",
        },
      ],
    });

    await expect(service.create({ input: mentorInput, userId: USER_ID })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate,
    });
    expect(createRelationship).not.toHaveBeenCalled();
  });

  it("creates a directed edge when the same type exists only in the opposite direction", async () => {
    const { createRelationship, service } = createService({
      duplicates: [
        {
          customType: null,
          directionality: "directed",
          id: "existing",
          sourceCharacterId: ALICE,
          targetCharacterId: BOB,
          type: "mentor_of",
        },
      ],
    });

    await service.create({ input: mentorInput, userId: USER_ID });

    expect(createRelationship).toHaveBeenCalledTimes(1);
  });

  it("takes the pair lock first and the identity lock second, both inside the transaction", async () => {
    const { acquireRelationshipLock, service } = createService();

    await service.create({
      input: baseInput({ sourceCharacterId: BOB, targetCharacterId: ALICE }),
      userId: USER_ID,
    });

    expect(acquireRelationshipLock.mock.calls).toEqual([
      [
        {
          key: buildRelationshipPairLockKey({
            firstCharacterId: ALICE,
            secondCharacterId: BOB,
            userId: USER_ID,
          }),
        },
        TX,
      ],
      [
        {
          key: buildRelationshipLockKey({
            directionality: "symmetric",
            normalizedCustomType: null,
            sourceCharacterId: ALICE,
            targetCharacterId: BOB,
            type: "friend_of",
            userId: USER_ID,
          }),
        },
        TX,
      ],
    ]);
  });

  it("takes the reader's lineage lock before the pair lock for a parental link", async () => {
    const { acquireRelationshipLock, findLineageEdges, service } = createService();

    await service.create({
      input: baseInput({
        category: "family",
        directionality: "directed",
        type: "biological_parent_of",
      }),
      userId: USER_ID,
    });

    expect(acquireRelationshipLock).toHaveBeenCalledTimes(3);
    expect(acquireRelationshipLock).toHaveBeenNthCalledWith(
      1,
      { key: buildLineageLockKey(USER_ID) },
      TX,
    );
    expect(Math.max(...acquireRelationshipLock.mock.invocationCallOrder)).toBeLessThan(
      Math.min(...findLineageEdges.mock.invocationCallOrder),
    );
  });

  it("takes the lineage lock when an update turns a link into a parental one", async () => {
    const { acquireRelationshipLock, service } = createService({
      existing: customEdge({
        category: "social",
        customType: null,
        directionality: "directed",
        type: "mentor_of",
      }),
    });

    await service.update({
      input: {
        category: "family",
        confirmWarnings: false,
        type: "biological_parent_of",
      },
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(acquireRelationshipLock).toHaveBeenNthCalledWith(
      1,
      { key: buildLineageLockKey(USER_ID) },
      TX,
    );
  });

  it("takes both locks before it looks up duplicates", async () => {
    const { acquireRelationshipLock, findDuplicateCandidates, service } = createService();

    await service.create({ input: baseInput(), userId: USER_ID });

    const lockOrders = acquireRelationshipLock.mock.invocationCallOrder;
    const lookupOrders = findDuplicateCandidates.mock.invocationCallOrder;
    expect(lockOrders).toHaveLength(2);
    expect(lookupOrders).toHaveLength(1);
    expect(Math.max(...lockOrders)).toBeLessThan(Math.min(...lookupOrders));
  });

  it("serializes every type between the same two characters on one pair lock", async () => {
    const friendship = createService();
    const mentorship = createService();

    await friendship.service.create({ input: baseInput(), userId: USER_ID });
    await mentorship.service.create({ input: mentorInput, userId: USER_ID });

    const pairLock = {
      key: buildRelationshipPairLockKey({
        firstCharacterId: ALICE,
        secondCharacterId: BOB,
        userId: USER_ID,
      }),
    };
    expect(friendship.acquireRelationshipLock).toHaveBeenNthCalledWith(1, pairLock, TX);
    expect(mentorship.acquireRelationshipLock).toHaveBeenNthCalledWith(1, pairLock, TX);
  });
});

describe("CharacterRelationshipsService duplicate rule on update", () => {
  const friendship = customEdge({
    category: "social",
    customType: null,
    directionality: "symmetric",
    type: "friend_of",
  });
  const enmityBetweenAliceAndBob = {
    customType: null,
    directionality: "symmetric",
    sourceCharacterId: ALICE,
    targetCharacterId: BOB,
    type: "enemy_of",
  };

  it("ignores the relationship itself among the duplicate candidates", async () => {
    const { service, updateRelationship } = createService({
      duplicates: [{ ...enmityBetweenAliceAndBob, id: REL_ID }],
      existing: friendship,
    });

    await service.update({
      input: patchInput({ category: "conflict", type: "enemy_of" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(updateRelationship).toHaveBeenCalledTimes(1);
  });

  it("rejects a type change into a relationship that exists under another id", async () => {
    const { service, updateRelationship } = createService({
      duplicates: [{ ...enmityBetweenAliceAndBob, id: "other-edge" }],
      existing: friendship,
    });

    await expect(
      service.update({
        input: patchInput({ category: "conflict", type: "enemy_of" }),
        relationshipId: REL_ID,
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("rejects a type change into the inverse of an existing relationship", async () => {
    const { service, updateRelationship } = createService({
      duplicates: [
        {
          customType: null,
          directionality: "directed",
          id: "other-edge",
          sourceCharacterId: ALICE,
          targetCharacterId: BOB,
          type: "mentor_of",
        },
      ],
      existing: customEdge({
        category: "social",
        customType: null,
        directionality: "directed",
        sourceCharacterId: BOB,
        targetCharacterId: ALICE,
        type: "distrusts",
      }),
    });

    await expect(
      service.update({
        input: patchInput({ category: "mentorship", type: "pupil_of" }),
        relationshipId: REL_ID,
        userId: USER_ID,
      }),
    ).rejects.toMatchObject({ code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("takes no lock and looks up no duplicates on a label-only patch", async () => {
    const { acquireRelationshipLock, findDuplicateCandidates, service, updateRelationship } =
      createService({
        existing: customEdge({
          category: "mentorship",
          customType: null,
          directionality: "directed",
          type: "mentor_of",
        }),
      });

    await service.update({
      input: patchInput({ sourceLabel: "Master" }),
      relationshipId: REL_ID,
      userId: USER_ID,
    });

    expect(acquireRelationshipLock).not.toHaveBeenCalled();
    expect(findDuplicateCandidates).not.toHaveBeenCalled();
    expect(updateRelationship).toHaveBeenCalledTimes(1);
  });
});

describe("CharacterRelationshipsService direction change", () => {
  const unrequitedLove = customEdge({
    category: "romantic",
    customType: null,
    sourceLabel: "Admirer",
    targetLabel: "Idol",
    type: "unrequited_love_for",
  });
  const flipped = {
    sourceCharacterId: BOB,
    sourceLabel: "Idol",
    targetCharacterId: ALICE,
    targetLabel: "Admirer",
  };

  function update(
    service: CharacterRelationshipsService,
    patch: Partial<UpdateCharacterRelationship>,
  ): Promise<unknown> {
    return service.update({ input: patchInput(patch), relationshipId: REL_ID, userId: USER_ID });
  }

  it("flips a one-way edge on the same row and leaves its book states alone", async () => {
    const { createBookStates, createRelationship, service, updateRelationship } = createService({
      existing: unrequitedLove,
    });

    await update(service, { sourceCharacterId: BOB });

    expect(updateRelationship).toHaveBeenCalledWith(
      { data: expect.objectContaining(flipped), relationshipId: REL_ID, userId: USER_ID },
      TX,
    );
    expect(createRelationship).not.toHaveBeenCalled();
    expect(createBookStates).not.toHaveBeenCalled();
  });

  it("does not flip back when the same source is sent again", async () => {
    const { service, updateRelationship } = createService({
      existing: { ...unrequitedLove, ...flipped },
    });

    await update(service, { sourceCharacterId: BOB });

    const [call] = updateRelationship.mock.calls;
    expect(call?.[0].data).not.toHaveProperty("sourceCharacterId");
    expect(call?.[0].data).toMatchObject({ sourceLabel: "Idol", targetLabel: "Admirer" });
  });

  it("flips a directed custom edge", async () => {
    const { service, updateRelationship } = createService({ existing: customEdge() });

    await update(service, { sourceCharacterId: BOB });

    expect(updateRelationship).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ sourceCharacterId: BOB, targetCharacterId: ALICE }),
      }),
      TX,
    );
  });

  it("rejects a source that is not a participant and writes nothing", async () => {
    const { service, updateRelationship } = createService({ existing: unrequitedLove });

    await expect(update(service, { sourceCharacterId: CAROL })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
    });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("rejects a direction-only change of a symmetric edge", async () => {
    const { service, updateRelationship } = createService();

    await expect(update(service, { sourceCharacterId: BOB })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.validationFailed,
    });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("stores labels of a symmetric edge by character when they arrive in the other order", async () => {
    const { service, updateRelationship } = createService();

    await update(service, { sourceCharacterId: BOB, sourceLabel: "Bob role", targetLabel: null });

    const [call] = updateRelationship.mock.calls;
    expect(call?.[0].data).toMatchObject({ sourceLabel: null, targetLabel: "Bob role" });
    expect(call?.[0].data).not.toHaveProperty("sourceCharacterId");
  });

  it("changes a paired type to its inverse without touching the endpoints", async () => {
    const { service, updateRelationship } = createService({
      existing: customEdge({ category: "mentorship", customType: null, type: "mentor_of" }),
    });

    await update(service, { category: "mentorship", sourceCharacterId: ALICE, type: "pupil_of" });

    const [call] = updateRelationship.mock.calls;
    expect(call?.[0].data).toMatchObject({ type: "pupil_of" });
    expect(call?.[0].data).not.toHaveProperty("sourceCharacterId");
  });

  it("keeps the type of a paired edge when only the source changes", async () => {
    const { service, updateRelationship } = createService({
      existing: customEdge({ category: "mentorship", customType: null, type: "mentor_of" }),
    });

    await update(service, { sourceCharacterId: BOB });

    const [call] = updateRelationship.mock.calls;
    expect(call?.[0].data).toMatchObject({ sourceCharacterId: BOB, targetCharacterId: ALICE });
    expect(call?.[0].data).not.toHaveProperty("type");
  });

  it("asks to confirm a flip that contradicts another edge of the pair", async () => {
    const { findPairRelationships, service, updateRelationship } = createService({
      existing: unrequitedLove,
      pairRelationships: [pairRelationship({ id: "returned", type: "unrequited_love_for" })],
    });

    await expect(update(service, { sourceCharacterId: BOB })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.ruleWarning,
    });
    expect(findPairRelationships).toHaveBeenCalledWith(
      expect.objectContaining({ excludeRelationshipId: REL_ID }),
      TX,
    );
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("rejects a flip into a relationship that exists under another id", async () => {
    const { service, updateRelationship } = createService({
      duplicates: [
        {
          customType: null,
          directionality: "directed",
          id: "other-edge",
          sourceCharacterId: BOB,
          targetCharacterId: ALICE,
          type: "unrequited_love_for",
        },
      ],
      existing: unrequitedLove,
    });

    await expect(update(service, { sourceCharacterId: BOB })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.duplicate,
    });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("decides from the row it reads after the pair lock", async () => {
    const { acquireRelationshipLock, findOwnedRelationshipBare, service, updateRelationship } =
      createService({ existing: { ...unrequitedLove, ...flipped } });
    findOwnedRelationshipBare.mockResolvedValueOnce(unrequitedLove);

    await update(service, { sourceCharacterId: BOB });

    expect(acquireRelationshipLock.mock.calls.map(([lock]) => lock.key)).toEqual([
      buildLineageLockKey(USER_ID),
      buildRelationshipPairLockKey({
        firstCharacterId: ALICE,
        secondCharacterId: BOB,
        userId: USER_ID,
      }),
    ]);
    const [, lockedRead] = findOwnedRelationshipBare.mock.invocationCallOrder;
    expect(lockedRead).toBeGreaterThan(
      Math.max(...acquireRelationshipLock.mock.invocationCallOrder),
    );
    const [call] = updateRelationship.mock.calls;
    expect(call?.[0].data).not.toHaveProperty("sourceCharacterId");
  });

  it("answers not found when the row disappears while the lock is awaited", async () => {
    const { findOwnedRelationshipBare, service, updateRelationship } = createService();
    findOwnedRelationshipBare.mockResolvedValueOnce(unrequitedLove).mockResolvedValueOnce(null);

    await expect(update(service, { sourceCharacterId: BOB })).rejects.toMatchObject({
      code: CHARACTER_RELATIONSHIP_ERROR_CODES.notFound,
    });
    expect(updateRelationship).not.toHaveBeenCalled();
  });

  it("records a role suggestion only for the character whose label changed", async () => {
    const { service, upsertRoleSuggestionUsage } = createService({ existing: unrequitedLove });

    await update(service, { sourceCharacterId: BOB, sourceLabel: "Idol", targetLabel: "Suitor" });

    expect(upsertRoleSuggestionUsage).toHaveBeenCalledTimes(1);
    expect(upsertRoleSuggestionUsage).toHaveBeenCalledWith(
      expect.objectContaining({ label: "Suitor" }),
      TX,
    );
  });
});
