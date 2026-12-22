import { describe, expect, it } from "vitest";

import type {
  MergeRelationshipBookState,
  MergeRelationshipRow,
  RelationshipMergePlan,
} from "./character-relationship-merge.js";

import {
  buildLineageLockKey,
  buildRelationshipLockKey,
  buildRelationshipPairLockKey,
} from "./character-relationship-graph.js";
import {
  buildRelationshipMergeLockKeys,
  collectMergeRuleFindings,
  planRelationshipMerge,
} from "./character-relationship-merge.js";

const USER = "11111111-1111-1111-1111-111111111111";
const SURVIVOR = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LOSER = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const THIRD = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const FOURTH = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const LOWEST = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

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

function findingRules({
  lineageEdges = [],
  loserRows,
  survivorRows,
}: {
  lineageEdges?: MergeRelationshipRow[];
  loserRows: MergeRelationshipRow[];
  survivorRows: MergeRelationshipRow[];
}): unknown[] {
  return collectMergeRuleFindings({
    lineageEdges: [...lineageEdges, ...loserRows, ...survivorRows],
    loserId: LOSER,
    plan: plan({ loserRows, survivorRows }),
    survivorId: SURVIVOR,
  }).map((finding) => finding.rule);
}

function friendship(
  overrides: Partial<MergeRelationshipRow> & { id: string },
): MergeRelationshipRow {
  return {
    bookStates: [],
    category: "social",
    customType: null,
    directionality: "symmetric",
    isCanonical: false,
    sourceCharacterId: LOSER,
    sourceLabel: null,
    targetCharacterId: THIRD,
    targetLabel: null,
    type: "friend_of",
    ...overrides,
  };
}

function lineage({
  from,
  id,
  to,
  type,
}: {
  from: string;
  id: string;
  to: string;
  type: string;
}): MergeRelationshipRow {
  return friendship({
    category: "family",
    directionality: "directed",
    id,
    sourceCharacterId: from,
    targetCharacterId: to,
    type,
  });
}

function plan({
  loserRows,
  survivorRows = [],
}: {
  loserRows: MergeRelationshipRow[];
  survivorRows?: MergeRelationshipRow[];
}): RelationshipMergePlan {
  return planRelationshipMerge({ loserId: LOSER, loserRows, survivorId: SURVIVOR, survivorRows });
}

describe("planRelationshipMerge edges", () => {
  it("refuses an edge that would connect the survivor to itself", () => {
    const result = plan({
      loserRows: [friendship({ id: "self", targetCharacterId: SURVIVOR })],
    });

    expect(result.conflicts).toEqual([{ kind: "self_edge", relationshipId: "self" }]);
    expect(result.repoints).toEqual([]);
  });

  it("repoints a symmetric edge in canonical order and keeps each label with its character", () => {
    const result = plan({
      loserRows: [
        friendship({
          id: "moved",
          sourceCharacterId: LOWEST,
          sourceLabel: "elder",
          targetCharacterId: LOSER,
          targetLabel: "younger",
        }),
        friendship({
          id: "reordered",
          sourceCharacterId: THIRD,
          sourceLabel: "elder",
          targetCharacterId: LOSER,
          targetLabel: "younger",
        }),
      ],
    });

    expect(result.conflicts).toEqual([]);
    expect(result.repoints).toEqual([
      expect.objectContaining({
        id: "moved",
        sourceCharacterId: LOWEST,
        sourceLabel: "elder",
        targetCharacterId: SURVIVOR,
        targetLabel: "younger",
      }),
      expect.objectContaining({
        id: "reordered",
        sourceCharacterId: SURVIVOR,
        sourceLabel: "younger",
        targetCharacterId: THIRD,
        targetLabel: "elder",
      }),
    ]);
  });

  it("recognizes the inverse type as the same relationship and compares labels by character", () => {
    const survivorEdge = friendship({
      category: "mentorship",
      directionality: "directed",
      id: "kept",
      sourceCharacterId: SURVIVOR,
      sourceLabel: "master",
      targetLabel: "novice",
      type: "mentor_of",
    });
    const loserEdge = friendship({
      category: "mentorship",
      directionality: "directed",
      id: "inverse",
      sourceCharacterId: THIRD,
      sourceLabel: "novice",
      targetCharacterId: LOSER,
      targetLabel: "master",
      type: "pupil_of",
    });

    const result = plan({ loserRows: [loserEdge], survivorRows: [survivorEdge] });

    expect(result.conflicts).toEqual([]);
    expect(result.dropIds).toEqual(["inverse"]);
    expect(result.repoints).toEqual([]);
  });

  it("refuses a duplicate edge whose label for the same character differs", () => {
    const result = plan({
      loserRows: [friendship({ id: "dup", sourceLabel: "rival" })],
      survivorRows: [
        friendship({ id: "kept", sourceCharacterId: SURVIVOR, sourceLabel: "best man" }),
      ],
    });

    expect(result.conflicts).toEqual([{ kind: "edge_values", relationshipId: "dup" }]);
    expect(result.labelFills).toEqual([]);
  });

  it("keeps a label that only the survivor's edge has", () => {
    const result = plan({
      loserRows: [friendship({ id: "dup" })],
      survivorRows: [
        friendship({ id: "kept", sourceCharacterId: SURVIVOR, sourceLabel: "best man" }),
      ],
    });

    expect(result).toMatchObject({ conflicts: [], dropIds: ["dup"], labelFills: [] });
  });

  it("copies a label that only the dropped edge has to the same character of the kept edge", () => {
    const result = plan({
      loserRows: [
        friendship({
          category: "mentorship",
          directionality: "directed",
          id: "dup",
          sourceCharacterId: THIRD,
          sourceLabel: "novice",
          targetCharacterId: LOSER,
          type: "pupil_of",
        }),
      ],
      survivorRows: [
        friendship({
          category: "mentorship",
          directionality: "directed",
          id: "kept",
          sourceCharacterId: SURVIVOR,
          sourceLabel: "master",
          type: "mentor_of",
        }),
      ],
    });

    expect(result.conflicts).toEqual([]);
    expect(result.labelFills).toEqual([
      expect.objectContaining({
        id: "kept",
        sourceCharacterId: SURVIVOR,
        sourceLabel: "master",
        targetCharacterId: THIRD,
        targetLabel: "novice",
      }),
    ]);
  });

  it.each([
    { hidden: "loser", name: "the dropped edge" },
    { hidden: "survivor", name: "the kept edge" },
  ])("refuses to reveal a label that only $name has and hides as a spoiler", ({ hidden }) => {
    const hiddenEdge = {
      bookStates: [bookState({ bookId: "book-a", id: "state-a", isTypeSpoiler: true })],
      sourceLabel: "secret",
    };
    const openEdge = { bookStates: [bookState({ bookId: "book-b", id: "state-b" })] };
    const result = plan({
      loserRows: [friendship({ id: "dup", ...(hidden === "loser" ? hiddenEdge : openEdge) })],
      survivorRows: [
        friendship({
          id: "kept",
          sourceCharacterId: SURVIVOR,
          ...(hidden === "loser" ? openEdge : hiddenEdge),
        }),
      ],
    });

    expect(result.conflicts).toEqual([{ kind: "edge_values", relationshipId: "dup" }]);
    expect(result).toMatchObject({ labelFills: [], stateTransfers: [] });
  });

  it("accumulates labels of two loser edges on the survivor's edge", () => {
    const result = plan({
      loserRows: [
        friendship({ id: "first", sourceLabel: "best man" }),
        friendship({ id: "second", targetLabel: "groom" }),
      ],
      survivorRows: [friendship({ id: "kept", sourceCharacterId: SURVIVOR })],
    });

    expect(result).toMatchObject({ conflicts: [], dropIds: ["first", "second"] });
    expect(result.labelFills).toEqual([
      expect.objectContaining({ id: "kept", sourceLabel: "best man", targetLabel: "groom" }),
    ]);
  });

  it("carries the label of a second loser edge in the repoint of the first", () => {
    const result = plan({
      loserRows: [
        friendship({ id: "first", sourceLabel: "best man" }),
        friendship({ id: "second", targetLabel: "groom" }),
      ],
    });

    expect(result).toMatchObject({ conflicts: [], dropIds: ["second"], labelFills: [] });
    expect(result.repoints).toEqual([
      expect.objectContaining({ id: "first", sourceLabel: "best man", targetLabel: "groom" }),
    ]);
  });

  it("refuses a label that differs from one copied from an earlier loser edge", () => {
    const result = plan({
      loserRows: [
        friendship({ id: "first", sourceLabel: "best man" }),
        friendship({ id: "second", sourceLabel: "rival" }),
      ],
      survivorRows: [friendship({ id: "kept", sourceCharacterId: SURVIVOR })],
    });

    expect(result.conflicts).toEqual([{ kind: "edge_values", relationshipId: "second" }]);
  });

  it.each([
    { conflicts: [], dropped: false, kept: true },
    {
      conflicts: [{ kind: "edge_values", relationshipId: "dup" }],
      dropped: true,
      kept: false,
    },
  ])(
    "handles a canonical flag of $kept on the kept edge and $dropped on the dropped one",
    ({ conflicts, dropped, kept }) => {
      const result = plan({
        loserRows: [friendship({ id: "dup", isCanonical: dropped })],
        survivorRows: [friendship({ id: "kept", isCanonical: kept, sourceCharacterId: SURVIVOR })],
      });

      expect(result.conflicts).toEqual(conflicts);
    },
  );

  it("refuses a custom duplicate whose directionality differs", () => {
    const custom = { category: "custom", customType: "Oath", type: "custom" };
    const result = plan({
      loserRows: [friendship({ ...custom, directionality: "directed", id: "dup" })],
      survivorRows: [
        friendship({ ...custom, customType: "oath", id: "kept", sourceCharacterId: SURVIVOR }),
      ],
    });

    expect(result.conflicts).toEqual([{ kind: "edge_values", relationshipId: "dup" }]);
  });
});

describe("planRelationshipMerge book states", () => {
  const survivorEdge = friendship({
    bookStates: [bookState({ bookId: "book-1", description: "allies", id: "kept-1" })],
    id: "kept",
    sourceCharacterId: SURVIVOR,
  });

  it("transfers states of other books and coalesces an equivalent state of the same book", () => {
    const result = plan({
      loserRows: [
        friendship({
          bookStates: [
            bookState({ bookId: "book-1", description: "allies", id: "same" }),
            bookState({ bookId: "book-2", id: "other" }),
          ],
          id: "dup",
        }),
      ],
      survivorRows: [survivorEdge],
    });

    expect(result).toMatchObject({
      coalescedStateIds: ["same"],
      conflicts: [],
      dropIds: ["dup"],
      stateTransfers: [{ stateIds: ["other"], toRelationshipId: "kept" }],
    });
  });

  it.each<{ field: string; overrides: Partial<MergeRelationshipBookState> }>([
    { field: "status", overrides: { status: "ended" } },
    { field: "description", overrides: { description: "rivals" } },
    { field: "introducedChapter", overrides: { introducedChapter: "3" } },
    { field: "introducedPage", overrides: { introducedPage: 10 } },
    { field: "introducedAudioSeconds", overrides: { introducedAudioSeconds: 60 } },
    { field: "endedChapter", overrides: { endedChapter: "9" } },
    { field: "endedPage", overrides: { endedPage: 90 } },
    { field: "endedAudioSeconds", overrides: { endedAudioSeconds: 600 } },
    { field: "isTypeSpoiler", overrides: { isTypeSpoiler: true } },
    { field: "isDescriptionSpoiler", overrides: { isDescriptionSpoiler: true } },
    { field: "hideRelationshipAsSpoiler", overrides: { hideRelationshipAsSpoiler: true } },
  ])("refuses two states of one book that differ in $field", ({ overrides }) => {
    const result = plan({
      loserRows: [
        friendship({
          bookStates: [
            bookState({ bookId: "book-1", description: "allies", id: "differs", ...overrides }),
          ],
          id: "dup",
        }),
      ],
      survivorRows: [survivorEdge],
    });

    expect(result.conflicts).toEqual([{ kind: "book_state", relationshipId: "dup" }]);
  });

  it("collapses two loser edges onto the first one and moves its states there", () => {
    const result = plan({
      loserRows: [
        friendship({ bookStates: [bookState({ bookId: "book-1", id: "s1" })], id: "first" }),
        friendship({
          bookStates: [
            bookState({ bookId: "book-1", id: "s2" }),
            bookState({ bookId: "book-2", id: "s3" }),
          ],
          id: "second",
        }),
      ],
    });

    expect(result).toMatchObject({
      coalescedStateIds: ["s2"],
      conflicts: [],
      dropIds: ["second"],
      stateTransfers: [{ stateIds: ["s3"], toRelationshipId: "first" }],
    });
    expect(result.repoints.map((row) => row.id)).toEqual(["first"]);
  });

  it("coalesces a state against one transferred from an earlier loser edge", () => {
    const result = plan({
      loserRows: [
        friendship({ bookStates: [bookState({ bookId: "book-2", id: "s2" })], id: "first" }),
        friendship({ bookStates: [bookState({ bookId: "book-2", id: "s3" })], id: "second" }),
      ],
      survivorRows: [survivorEdge],
    });

    expect(result).toMatchObject({
      coalescedStateIds: ["s3"],
      conflicts: [],
      dropIds: ["first", "second"],
      stateTransfers: [{ stateIds: ["s2"], toRelationshipId: "kept" }],
    });
  });

  it("refuses when a state differs from one transferred from an earlier loser edge", () => {
    const result = plan({
      loserRows: [
        friendship({ bookStates: [bookState({ bookId: "book-2", id: "s2" })], id: "first" }),
        friendship({
          bookStates: [bookState({ bookId: "book-2", id: "s3", status: "ended" })],
          id: "second",
        }),
      ],
      survivorRows: [survivorEdge],
    });

    expect(result.conflicts).toEqual([{ kind: "book_state", relationshipId: "second" }]);
  });
});

describe("collectMergeRuleFindings", () => {
  it("reports a hard conflict between a moved edge and an edge of the survivor", () => {
    expect(
      findingRules({
        loserRows: [lineage({ from: THIRD, id: "moved", to: LOSER, type: "biological_parent_of" })],
        survivorRows: [
          lineage({ from: SURVIVOR, id: "kept", to: THIRD, type: "biological_parent_of" }),
        ],
      }),
    ).toEqual(["mutual_biological_parent"]);
  });

  it("reports a warning that the merge would introduce", () => {
    expect(
      findingRules({
        loserRows: [lineage({ from: THIRD, id: "moved", to: LOSER, type: "adoptive_parent_of" })],
        survivorRows: [
          lineage({ from: SURVIVOR, id: "kept", to: THIRD, type: "adoptive_parent_of" }),
        ],
      }),
    ).toEqual(["mutual_parenthood"]);
  });

  it("ignores a warning both loser edges already had", () => {
    expect(
      findingRules({
        loserRows: [
          lineage({ from: LOSER, id: "one", to: THIRD, type: "adoptive_parent_of" }),
          lineage({ from: THIRD, id: "two", to: LOSER, type: "adoptive_parent_of" }),
        ],
        survivorRows: [],
      }),
    ).toEqual([]);
  });

  it("ignores a historical warning when one of its edges collapses into the survivor's copy", () => {
    expect(
      findingRules({
        loserRows: [
          lineage({ from: LOSER, id: "dup", to: THIRD, type: "adoptive_parent_of" }),
          lineage({ from: THIRD, id: "moved", to: LOSER, type: "adoptive_parent_of" }),
        ],
        survivorRows: [
          lineage({ from: SURVIVOR, id: "kept", to: THIRD, type: "adoptive_parent_of" }),
        ],
      }),
    ).toEqual([]);
  });

  it("reports a lineage cycle closed by joining the two characters", () => {
    expect(
      findingRules({
        lineageEdges: [
          lineage({ from: THIRD, id: "between", to: FOURTH, type: "biological_parent_of" }),
        ],
        loserRows: [
          lineage({ from: FOURTH, id: "moved", to: LOSER, type: "biological_parent_of" }),
        ],
        survivorRows: [
          lineage({ from: SURVIVOR, id: "kept", to: THIRD, type: "biological_parent_of" }),
        ],
      }),
    ).toEqual(["lineage_cycle"]);
  });

  it("ignores a lineage cycle the loser was already part of", () => {
    expect(
      findingRules({
        lineageEdges: [lineage({ from: THIRD, id: "between", to: FOURTH, type: "ancestor_of" })],
        loserRows: [
          lineage({ from: LOSER, id: "out", to: THIRD, type: "ancestor_of" }),
          lineage({ from: FOURTH, id: "in", to: LOSER, type: "ancestor_of" }),
        ],
        survivorRows: [],
      }),
    ).toEqual([]);
  });
});

describe("buildRelationshipMergeLockKeys", () => {
  it("orders the lineage lock first, then sorted pair locks, then identity locks", () => {
    const keys = buildRelationshipMergeLockKeys({
      loserId: LOSER,
      loserRows: [lineage({ from: LOSER, id: "moved", to: THIRD, type: "biological_parent_of" })],
      survivorId: SURVIVOR,
      userId: USER,
    });

    expect(keys).toEqual([
      buildLineageLockKey(USER),
      buildRelationshipPairLockKey({
        firstCharacterId: SURVIVOR,
        secondCharacterId: THIRD,
        userId: USER,
      }),
      buildRelationshipPairLockKey({
        firstCharacterId: LOSER,
        secondCharacterId: THIRD,
        userId: USER,
      }),
      buildRelationshipLockKey({
        directionality: "directed",
        normalizedCustomType: null,
        sourceCharacterId: SURVIVOR,
        targetCharacterId: THIRD,
        type: "biological_parent_of",
        userId: USER,
      }),
    ]);
  });

  it("takes no lineage lock when no moved edge is a lineage edge", () => {
    expect(
      buildRelationshipMergeLockKeys({
        loserId: LOSER,
        loserRows: [friendship({ id: "moved" })],
        survivorId: SURVIVOR,
        userId: USER,
      }),
    ).not.toContain(buildLineageLockKey(USER));
  });
});
