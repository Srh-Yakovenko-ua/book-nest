import { describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../../generated/prisma/client.js";
import type { CharacterRelationshipsRepository } from "../infrastructure/character-relationships.repository.js";
import type {
  CharacterDeletionImpact,
  CharactersRepository,
} from "../infrastructure/characters.repository.js";
import type { RelationshipReaderScopeResolver } from "./relationship-reader-scope.resolver.js";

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
