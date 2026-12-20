import { describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../../generated/prisma/client.js";
import type {
  ReaderBook,
  RelationshipReaderContext,
} from "../domain/relationship-reader-projection.js";
import type {
  CharacterRelationshipsRepository,
  ImpactRelationshipRow,
} from "../infrastructure/character-relationships.repository.js";
import type {
  CharacterDeletionImpact,
  CharactersRepository,
} from "../infrastructure/characters.repository.js";
import type { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

import { fingerprintImpact } from "../../../core/impact-fingerprint.js";
import { fakeOf } from "../../../test/fake.js";
import { TEST_IDS } from "../../../test/ids.js";
import { CharacterImpactAssessor } from "./character-impact.assessor.js";

const CHARACTER_ID = "66666666-6666-4666-8666-666666666666";
const TX = fakeOf<Prisma.TransactionClient>({});

const NO_IMPACT: CharacterDeletionImpact = {
  aliasCount: 0,
  appearanceCount: 0,
  factCount: 0,
  formCount: 0,
  groupCount: 0,
  roleCount: 0,
  tagCount: 0,
  theoryCount: 0,
  unlinkedNoteCount: 0,
};

function createAssessor() {
  const events: string[] = [];
  const reads = {
    countDeletionImpact: vi.fn(async () => {
      await Promise.resolve();
      events.push("counts settled");
      return NO_IMPACT;
    }),
    findImpactRelationships: vi.fn(() => {
      events.push("relationships started");
      return Promise.resolve([]);
    }),
    resolveGlobal: vi.fn().mockResolvedValue({ books: new Map(), scope: { kind: "global" } }),
  };
  const assessor = new CharacterImpactAssessor(
    fakeOf<CharactersRepository>({ countDeletionImpact: reads.countDeletionImpact }),
    fakeOf<CharacterRelationshipsRepository>({
      findImpactRelationships: reads.findImpactRelationships,
    }),
    fakeOf<RelationshipReaderScopeResolver>({ resolveGlobal: reads.resolveGlobal }),
  );
  return { assessor, events, reads };
}

describe("CharacterImpactAssessor.assessDeletion", () => {
  it("reads the impact and the reader context on the transaction client", async () => {
    const { assessor, reads } = createAssessor();

    await assessor.assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user }, TX);

    expect(reads.countDeletionImpact).toHaveBeenCalledWith({ characterId: CHARACTER_ID }, TX);
    expect(reads.findImpactRelationships).toHaveBeenCalledWith(
      { characterId: CHARACTER_ID, userId: TEST_IDS.user },
      TX,
    );
    expect(reads.resolveGlobal).toHaveBeenCalledWith({ bookIds: [], userId: TEST_IDS.user }, TX);
  });

  it("runs the impact queries one after another on the transaction client", async () => {
    const { assessor, events } = createAssessor();

    await assessor.assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user }, TX);

    expect(events).toEqual(["counts settled", "relationships started"]);
  });

  it("keeps the preview reads concurrent on the default connection", async () => {
    const { assessor, events, reads } = createAssessor();

    await assessor.assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user });

    expect(events).toEqual(["relationships started", "counts settled"]);
    expect(reads.countDeletionImpact).toHaveBeenCalledWith({ characterId: CHARACTER_ID });
    expect(reads.findImpactRelationships).toHaveBeenCalledWith({
      characterId: CHARACTER_ID,
      userId: TEST_IDS.user,
    });
    expect(reads.resolveGlobal).toHaveBeenCalledWith(
      { bookIds: [], userId: TEST_IDS.user },
      undefined,
    );
  });
});

const READER_SAFE_COUNTS: CharacterDeletionImpact = {
  aliasCount: 1,
  appearanceCount: 2,
  factCount: 3,
  formCount: 4,
  groupCount: 5,
  roleCount: 6,
  tagCount: 7,
  theoryCount: 8,
  unlinkedNoteCount: 9,
};

const STATE_BOOK_IDS = {
  first: "88888888-8888-4888-8888-888888888888",
  second: "77777777-7777-4777-8777-777777777777",
} as const;

const STATE_STAMP = new Date("2026-03-01T10:00:00.000Z");

type ImpactBookState = ImpactRelationshipRow["bookStates"][number];

function assessorReturning({
  counts,
  relationships,
}: {
  counts: CharacterDeletionImpact;
  relationships: ImpactRelationshipRow[];
}) {
  const context: RelationshipReaderContext = {
    books: new Map(
      Object.values(STATE_BOOK_IDS).map((bookId) => [bookId, finishedReaderBook(bookId)]),
    ),
    scope: { kind: "global" },
  };
  return new CharacterImpactAssessor(
    fakeOf<CharactersRepository>({ countDeletionImpact: vi.fn().mockResolvedValue(counts) }),
    fakeOf<CharacterRelationshipsRepository>({
      findImpactRelationships: vi.fn().mockResolvedValue(relationships),
    }),
    fakeOf<RelationshipReaderScopeResolver>({ resolveGlobal: vi.fn().mockResolvedValue(context) }),
  );
}

function finishedReaderBook(id: string): ReaderBook {
  return {
    id,
    partNumber: null,
    position: { kind: "finished" },
    seriesId: null,
    title: `Book ${id}`,
  };
}

function impactBookState(id: string, overrides: Partial<ImpactBookState> = {}): ImpactBookState {
  return {
    bookId: STATE_BOOK_IDS.first,
    createdAt: STATE_STAMP,
    description: null,
    endedAudioSeconds: null,
    endedChapter: null,
    endedPage: null,
    hideRelationshipAsSpoiler: false,
    id,
    introducedAudioSeconds: null,
    introducedChapter: null,
    introducedPage: null,
    isDescriptionSpoiler: false,
    isTypeSpoiler: false,
    relationshipId: "relationship",
    status: "active",
    updatedAt: STATE_STAMP,
    ...overrides,
  };
}

function relationshipWith(bookStates: ImpactBookState[]): ImpactRelationshipRow {
  return { bookStates, createdAt: STATE_STAMP, updatedAt: STATE_STAMP };
}

describe("CharacterImpactAssessor.assessDeletion fingerprint", () => {
  it("fingerprints exactly the reader-safe counts and the visible relationship counts", async () => {
    const assessor = assessorReturning({
      counts: READER_SAFE_COUNTS,
      relationships: [
        relationshipWith([
          impactBookState("visible-state"),
          impactBookState("hidden-state", {
            bookId: STATE_BOOK_IDS.second,
            hideRelationshipAsSpoiler: true,
          }),
        ]),
      ],
    });

    const preview = await assessor.assessDeletion({
      characterId: CHARACTER_ID,
      userId: TEST_IDS.user,
    });

    expect(preview).toEqual({
      aliasCount: 1,
      appearanceCount: 2,
      expectedImpact: fingerprintImpact({
        aliasCount: 1,
        appearanceCount: 2,
        factCount: 3,
        formCount: 4,
        groupCount: 5,
        relationshipBookStateCount: 1,
        relationshipCount: 1,
        roleCount: 6,
        tagCount: 7,
        theoryCount: 8,
        unlinkedNoteCount: 9,
      }),
      factCount: 3,
      formCount: 4,
      groupCount: 5,
      hiddenScope: "included_uncounted",
      relationshipBookStateCount: 1,
      relationshipCount: 1,
      roleCount: 6,
      tagCount: 7,
      theoryCount: 8,
      unlinkedNoteCount: 9,
    });
  });

  it("keeps the fingerprint when only a relationship state hidden as a spoiler is added", async () => {
    const before = await assessorReturning({
      counts: READER_SAFE_COUNTS,
      relationships: [relationshipWith([impactBookState("visible-state")])],
    }).assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user });

    const after = await assessorReturning({
      counts: READER_SAFE_COUNTS,
      relationships: [
        relationshipWith([
          impactBookState("visible-state"),
          impactBookState("hidden-state", {
            bookId: STATE_BOOK_IDS.second,
            hideRelationshipAsSpoiler: true,
          }),
        ]),
      ],
    }).assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user });

    expect(after.expectedImpact).toBe(before.expectedImpact);
  });

  it("changes the fingerprint when a visible relationship state is added", async () => {
    const before = await assessorReturning({
      counts: READER_SAFE_COUNTS,
      relationships: [relationshipWith([impactBookState("visible-state")])],
    }).assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user });

    const after = await assessorReturning({
      counts: READER_SAFE_COUNTS,
      relationships: [
        relationshipWith([
          impactBookState("visible-state"),
          impactBookState("second-visible-state", { bookId: STATE_BOOK_IDS.second }),
        ]),
      ],
    }).assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user });

    expect(after.relationshipBookStateCount).toBe(2);
    expect(after.expectedImpact).not.toBe(before.expectedImpact);
  });

  it("changes the fingerprint when a reader-safe count from the repository changes", async () => {
    const before = await assessorReturning({
      counts: READER_SAFE_COUNTS,
      relationships: [],
    }).assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user });

    const after = await assessorReturning({
      counts: { ...READER_SAFE_COUNTS, factCount: 4 },
      relationships: [],
    }).assessDeletion({ characterId: CHARACTER_ID, userId: TEST_IDS.user });

    expect(after.expectedImpact).not.toBe(before.expectedImpact);
  });
});
