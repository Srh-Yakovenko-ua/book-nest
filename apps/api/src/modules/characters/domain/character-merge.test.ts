import { describe, expect, it } from "vitest";

import type { CharacterMergePlanInput } from "./character-merge.js";
import type {
  MergeRelationshipBookState,
  MergeRelationshipRow,
} from "./character-relationship-merge.js";

import {
  aliasMergeKey,
  buildCharacterMergePlan,
  membershipMergeKey,
  resolveKeyedRepoint,
} from "./character-merge.js";
import { planRelationshipMerge } from "./character-relationship-merge.js";

const SURVIVOR = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LOSER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const THIRD = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const FOURTH = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function bookState({
  bookId,
  id,
}: Pick<MergeRelationshipBookState, "bookId" | "id">): MergeRelationshipBookState {
  return {
    bookId,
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
    status: "active",
  };
}

function mentorship(
  overrides: Partial<MergeRelationshipRow> & Pick<MergeRelationshipRow, "id" | "targetCharacterId">,
): MergeRelationshipRow {
  return {
    bookStates: [],
    category: "mentorship",
    customType: null,
    directionality: "directed",
    isCanonical: false,
    sourceCharacterId: LOSER,
    sourceLabel: null,
    targetLabel: null,
    type: "mentor_of",
    ...overrides,
  };
}

describe("resolveKeyedRepoint", () => {
  it("drops loser entries colliding with the survivor and moves the rest", () => {
    const plan = resolveKeyedRepoint({
      loserEntries: [
        { id: "l1", key: "book-a" },
        { id: "l2", key: "book-b" },
      ],
      survivorKeys: new Set(["book-a"]),
    });
    expect(plan.dropIds).toEqual(["l1"]);
    expect(plan.repointIds).toEqual(["l2"]);
  });

  it("dedupes loser entries that collide with each other", () => {
    const plan = resolveKeyedRepoint({
      loserEntries: [
        { id: "l1", key: "same" },
        { id: "l2", key: "same" },
      ],
      survivorKeys: new Set(),
    });
    expect(plan.dropIds).toEqual(["l2"]);
    expect(plan.repointIds).toEqual(["l1"]);
  });
});

describe("merge keys treat a null book as the global sentinel", () => {
  it("collapses null bookId aliases with the same name and type", () => {
    expect(aliasMergeKey({ bookId: null, normalizedName: "usul", type: "nickname" })).toBe(
      aliasMergeKey({ bookId: null, normalizedName: "usul", type: "nickname" }),
    );
    expect(aliasMergeKey({ bookId: "book-a", normalizedName: "usul", type: "nickname" })).not.toBe(
      aliasMergeKey({ bookId: null, normalizedName: "usul", type: "nickname" }),
    );
  });

  it("collapses null bookId memberships in the same group", () => {
    expect(membershipMergeKey({ bookId: null, groupId: "g" })).toBe(
      membershipMergeKey({ bookId: null, groupId: "g" }),
    );
  });
});

describe("buildCharacterMergePlan", () => {
  it("resolves every per-entity conflict deterministically and collects dropped media", () => {
    const relationshipPlan = planRelationshipMerge({
      loserId: LOSER,
      loserRows: [
        mentorship({ id: "rel-move", targetCharacterId: FOURTH }),
        mentorship({
          bookStates: [bookState({ bookId: "book-solo", id: "state-move" })],
          id: "rel-dup",
          targetCharacterId: THIRD,
        }),
      ],
      survivorId: SURVIVOR,
      survivorRows: [
        mentorship({ id: "rel-kept", sourceCharacterId: SURVIVOR, targetCharacterId: THIRD }),
      ],
    });

    const input: CharacterMergePlanInput = {
      loserAliases: [
        { bookId: null, id: "alias-dup", normalizedName: "usul", type: "nickname" },
        { bookId: null, id: "alias-move", normalizedName: "muaddib", type: "nickname" },
      ],
      loserAvatarMediaId: "media-avatar",
      loserBookCharacters: [
        {
          bookId: "book-shared",
          factCount: 0,
          id: "bc-drop",
          portraitMediaId: "media-portrait",
          roleCount: 2,
        },
        { bookId: "book-solo", factCount: 0, id: "bc-move", portraitMediaId: null, roleCount: 1 },
      ],
      loserForms: [
        { id: "form-drop", normalizedName: "true form", portraitMediaId: "media-form" },
        { id: "form-move", normalizedName: "alter ego", portraitMediaId: null },
      ],
      loserMemberships: [
        { bookId: null, groupId: "group-shared", id: "m-drop" },
        { bookId: null, groupId: "group-solo", id: "m-move" },
      ],
      loserTagIds: ["tag-dup", "tag-move"],
      loserTheoryCount: 3,
      relationshipPlan,
      survivorAliasKeys: [{ bookId: null, normalizedName: "usul", type: "nickname" }],
      survivorAppearances: [{ bookId: "book-shared", id: "bc-survivor" }],
      survivorFormKeys: ["true form"],
      survivorMembershipKeys: [{ bookId: null, groupId: "group-shared" }],
      survivorTagIds: ["tag-dup"],
    };

    const plan = buildCharacterMergePlan(input);

    expect(plan.counts).toEqual({
      aliases: { dropped: 1, moved: 1 },
      appearances: { dropped: 1, moved: 1 },
      facts: { dropped: 0, moved: 0 },
      forms: { dropped: 1, moved: 1 },
      memberships: { dropped: 1, moved: 1 },
      relationships: { dropped: 1, moved: 1 },
      roles: { dropped: 2, moved: 1 },
      tags: { dropped: 1, moved: 1 },
      theories: { dropped: 0, moved: 3 },
    });
    expect(plan.dropBookCharacterIds).toEqual(["bc-drop"]);
    expect(plan.repointBookCharacterIds).toEqual(["bc-move"]);
    expect(plan.dropAliasIds).toEqual(["alias-dup"]);
    expect(plan.repointAliasIds).toEqual(["alias-move"]);
    expect(plan.dropFormIds).toEqual(["form-drop"]);
    expect(plan.repointFormIds).toEqual(["form-move"]);
    expect(plan.dropTagIds).toEqual(["tag-dup"]);
    expect(plan.repointTagIds).toEqual(["tag-move"]);
    expect(plan.dropMembershipIds).toEqual(["m-drop"]);
    expect(plan.repointMembershipIds).toEqual(["m-move"]);
    expect(plan.relationshipRepoints.map((repoint) => repoint.id)).toEqual(["rel-move"]);
    expect(plan.dropRelationshipIds).toEqual(["rel-dup"]);
    expect(plan.relationshipStateTransfers).toEqual([
      { stateIds: ["state-move"], toRelationshipId: "rel-kept" },
    ]);
    expect(plan.coalescedRelationshipStateIds).toEqual([]);
    expect(plan.droppedMediaIds.sort()).toEqual(["media-avatar", "media-form", "media-portrait"]);
  });
});

describe("buildCharacterMergePlan fact handling", () => {
  type LoserAppearance = CharacterMergePlanInput["loserBookCharacters"][number];

  function loserAppearance({
    bookId,
    factCount,
    id,
  }: Pick<LoserAppearance, "bookId" | "factCount" | "id">): LoserAppearance {
    return { bookId, factCount, id, portraitMediaId: null, roleCount: 0 };
  }

  function appearancesOnlyInput({
    loserBookCharacters,
    survivorAppearances,
  }: Pick<
    CharacterMergePlanInput,
    "loserBookCharacters" | "survivorAppearances"
  >): CharacterMergePlanInput {
    return {
      loserAliases: [],
      loserAvatarMediaId: null,
      loserBookCharacters,
      loserForms: [],
      loserMemberships: [],
      loserTagIds: [],
      loserTheoryCount: 0,
      relationshipPlan: {
        coalescedStateIds: [],
        dropIds: [],
        labelFills: [],
        repoints: [],
        stateTransfers: [],
      },
      survivorAliasKeys: [],
      survivorAppearances,
      survivorFormKeys: [],
      survivorMembershipKeys: [],
      survivorTagIds: [],
    };
  }

  it("re-parents the facts of an overlapping appearance onto the survivor's appearance in that book", () => {
    const plan = buildCharacterMergePlan(
      appearancesOnlyInput({
        loserBookCharacters: [
          loserAppearance({ bookId: "book-a", factCount: 3, id: "bc-loser-a" }),
        ],
        survivorAppearances: [{ bookId: "book-a", id: "bc-survivor-a" }],
      }),
    );

    expect(plan.factReparents).toEqual([
      { fromBookCharacterId: "bc-loser-a", toBookCharacterId: "bc-survivor-a" },
    ]);
    expect(plan.dropBookCharacterIds).toEqual(["bc-loser-a"]);
    expect(plan.repointBookCharacterIds).toEqual([]);
    expect(plan.counts.facts).toEqual({ dropped: 0, moved: 3 });
  });

  it("keeps the facts of a non-overlapping appearance by re-pointing the appearance itself", () => {
    const plan = buildCharacterMergePlan(
      appearancesOnlyInput({
        loserBookCharacters: [
          loserAppearance({ bookId: "book-b", factCount: 2, id: "bc-loser-b" }),
        ],
        survivorAppearances: [{ bookId: "book-a", id: "bc-survivor-a" }],
      }),
    );

    expect(plan.factReparents).toEqual([]);
    expect(plan.dropBookCharacterIds).toEqual([]);
    expect(plan.repointBookCharacterIds).toEqual(["bc-loser-b"]);
    expect(plan.counts.facts).toEqual({ dropped: 0, moved: 2 });
  });

  it("re-parents every overlapping appearance, with or without facts, when overlap and non-overlap are mixed", () => {
    const plan = buildCharacterMergePlan(
      appearancesOnlyInput({
        loserBookCharacters: [
          loserAppearance({ bookId: "book-a", factCount: 4, id: "bc-loser-a" }),
          loserAppearance({ bookId: "book-b", factCount: 1, id: "bc-loser-b" }),
          loserAppearance({ bookId: "book-c", factCount: 0, id: "bc-loser-c" }),
        ],
        survivorAppearances: [
          { bookId: "book-a", id: "bc-survivor-a" },
          { bookId: "book-c", id: "bc-survivor-c" },
        ],
      }),
    );

    expect(plan.factReparents).toEqual([
      { fromBookCharacterId: "bc-loser-a", toBookCharacterId: "bc-survivor-a" },
      { fromBookCharacterId: "bc-loser-c", toBookCharacterId: "bc-survivor-c" },
    ]);
    expect(plan.dropBookCharacterIds).toEqual(["bc-loser-a", "bc-loser-c"]);
    expect(plan.repointBookCharacterIds).toEqual(["bc-loser-b"]);
    expect(plan.counts.facts).toEqual({ dropped: 0, moved: 5 });
  });

  it("counts every loser fact as moved and none as dropped when every loser appearance collides with the survivor", () => {
    const plan = buildCharacterMergePlan(
      appearancesOnlyInput({
        loserBookCharacters: [
          loserAppearance({ bookId: "book-a", factCount: 2, id: "bc-loser-a" }),
          loserAppearance({ bookId: "book-b", factCount: 2, id: "bc-loser-b" }),
        ],
        survivorAppearances: [
          { bookId: "book-a", id: "bc-survivor-a" },
          { bookId: "book-b", id: "bc-survivor-b" },
        ],
      }),
    );

    expect(plan.factReparents).toEqual([
      { fromBookCharacterId: "bc-loser-a", toBookCharacterId: "bc-survivor-a" },
      { fromBookCharacterId: "bc-loser-b", toBookCharacterId: "bc-survivor-b" },
    ]);
    expect(plan.counts.facts).toEqual({ dropped: 0, moved: 4 });
  });
});
