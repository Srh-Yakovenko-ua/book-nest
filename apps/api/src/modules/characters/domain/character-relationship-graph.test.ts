import { describe, expect, it } from "vitest";

import {
  buildRelationshipLockKey,
  buildRelationshipPairLockKey,
  canonicalizeRelationshipEndpoints,
  detectLineageCycleFindings,
} from "./character-relationship-graph.js";

const USER_ID = "11111111-1111-1111-1111-111111111111";
const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAROL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

describe("canonicalizeRelationshipEndpoints", () => {
  it("keeps the order for directed edges", () => {
    const result = canonicalizeRelationshipEndpoints({
      directionality: "directed",
      sourceCharacterId: BOB,
      sourceLabel: "mentor",
      targetCharacterId: ALICE,
      targetLabel: "student",
    });

    expect(result).toEqual({
      sourceCharacterId: BOB,
      sourceLabel: "mentor",
      targetCharacterId: ALICE,
      targetLabel: "student",
    });
  });

  it("orders symmetric edges by id and swaps the labels with them", () => {
    const result = canonicalizeRelationshipEndpoints({
      directionality: "symmetric",
      sourceCharacterId: BOB,
      sourceLabel: "husband",
      targetCharacterId: ALICE,
      targetLabel: "wife",
    });

    expect(result).toEqual({
      sourceCharacterId: ALICE,
      sourceLabel: "wife",
      targetCharacterId: BOB,
      targetLabel: "husband",
    });
  });
});

describe("buildRelationshipLockKey", () => {
  it("produces the same key for a symmetric pair regardless of order", () => {
    const forward = buildRelationshipLockKey({
      directionality: "symmetric",
      normalizedCustomType: null,
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "spouse_of",
      userId: USER_ID,
    });
    const backward = buildRelationshipLockKey({
      directionality: "symmetric",
      normalizedCustomType: null,
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "spouse_of",
      userId: USER_ID,
    });

    expect(forward).toBe(backward);
    expect(forward.startsWith("crel:")).toBe(true);
  });

  it("folds the normalized custom type into the key for custom edges", () => {
    const key = buildRelationshipLockKey({
      directionality: "directed",
      normalizedCustomType: "sworn rival",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "custom",
      userId: USER_ID,
    });

    expect(key).toContain("custom:sworn rival");
  });
});

describe("buildRelationshipPairLockKey", () => {
  const OTHER_USER_ID = "22222222-2222-2222-2222-222222222222";

  it("produces the same key whichever character comes first", () => {
    const forward = buildRelationshipPairLockKey({
      firstCharacterId: ALICE,
      secondCharacterId: BOB,
      userId: USER_ID,
    });
    const backward = buildRelationshipPairLockKey({
      firstCharacterId: BOB,
      secondCharacterId: ALICE,
      userId: USER_ID,
    });

    expect(forward).toBe(backward);
  });

  it("produces a different key for another user on the same pair", () => {
    const owner = buildRelationshipPairLockKey({
      firstCharacterId: ALICE,
      secondCharacterId: BOB,
      userId: USER_ID,
    });
    const otherUser = buildRelationshipPairLockKey({
      firstCharacterId: ALICE,
      secondCharacterId: BOB,
      userId: OTHER_USER_ID,
    });

    expect(owner).not.toBe(otherUser);
  });

  it("produces a different key for a pair that shares only one character", () => {
    const aliceAndBob = buildRelationshipPairLockKey({
      firstCharacterId: ALICE,
      secondCharacterId: BOB,
      userId: USER_ID,
    });
    const aliceAndCarol = buildRelationshipPairLockKey({
      firstCharacterId: ALICE,
      secondCharacterId: CAROL,
      userId: USER_ID,
    });

    expect(aliceAndBob).not.toBe(aliceAndCarol);
  });
});

describe("detectLineageCycleFindings", () => {
  const DAVE = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const LINEAGE_CYCLE = { relationshipId: null, rule: "lineage_cycle", severity: "warning" };

  it("returns nothing for a symmetric family type", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "sibling_of" },
      existingEdges: [],
    });

    expect(findings).toEqual([]);
  });

  it("returns nothing when no cycle is closed", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "biological_parent_of" },
      existingEdges: [
        { sourceCharacterId: ALICE, targetCharacterId: CAROL, type: "biological_parent_of" },
      ],
    });

    expect(findings).toEqual([]);
  });

  it("reports a biological cycle through an intermediate character as one lineage_cycle warning", () => {
    const findings = detectLineageCycleFindings({
      candidate: {
        sourceCharacterId: CAROL,
        targetCharacterId: ALICE,
        type: "biological_parent_of",
      },
      existingEdges: [
        { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "biological_parent_of" },
        { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "biological_parent_of" },
      ],
    });

    expect(findings).toEqual([LINEAGE_CYCLE]);
  });

  it("reports a cycle written with child, ancestor and descendant forms", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: ALICE, targetCharacterId: DAVE, type: "descendant_of" },
      existingEdges: [
        { sourceCharacterId: BOB, targetCharacterId: ALICE, type: "biological_child_of" },
        { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "ancestor_of" },
        { sourceCharacterId: DAVE, targetCharacterId: CAROL, type: "biological_child_of" },
      ],
    });

    expect(findings).toEqual([LINEAGE_CYCLE]);
  });

  it("leaves a direct mutual biological pair to the pair rules", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "biological_parent_of" },
      existingEdges: [
        { sourceCharacterId: BOB, targetCharacterId: ALICE, type: "biological_parent_of" },
      ],
    });

    expect(findings).toEqual([]);
  });

  it("leaves a direct mutual ancestor pair written with the inverse form to the pair rules", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "ancestor_of" },
      existingEdges: [{ sourceCharacterId: ALICE, targetCharacterId: BOB, type: "descendant_of" }],
    });

    expect(findings).toEqual([]);
  });

  it("still reports a cycle through an intermediate when a direct mutual edge also exists", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "biological_parent_of" },
      existingEdges: [
        { sourceCharacterId: BOB, targetCharacterId: ALICE, type: "biological_parent_of" },
        { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "biological_parent_of" },
        { sourceCharacterId: CAROL, targetCharacterId: ALICE, type: "biological_parent_of" },
      ],
    });

    expect(findings).toEqual([LINEAGE_CYCLE]);
  });

  it("ignores a loop of guardians", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: CAROL, targetCharacterId: ALICE, type: "guardian_of" },
      existingEdges: [
        { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "guardian_of" },
        { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "guardian_of" },
      ],
    });

    expect(findings).toEqual([]);
  });

  it("ignores a child who becomes the guardian of a biological ancestor", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: CAROL, targetCharacterId: ALICE, type: "guardian_of" },
      existingEdges: [
        { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "biological_parent_of" },
        { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "biological_parent_of" },
      ],
    });

    expect(findings).toEqual([]);
  });

  it("does not let a ward edge close a biological cycle", () => {
    const findings = detectLineageCycleFindings({
      candidate: {
        sourceCharacterId: CAROL,
        targetCharacterId: ALICE,
        type: "biological_parent_of",
      },
      existingEdges: [
        { sourceCharacterId: BOB, targetCharacterId: ALICE, type: "ward_of" },
        { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "biological_parent_of" },
      ],
    });

    expect(findings).toEqual([]);
  });

  it("does not let adoptive and step edges join a longer cycle", () => {
    const findings = detectLineageCycleFindings({
      candidate: {
        sourceCharacterId: CAROL,
        targetCharacterId: ALICE,
        type: "biological_parent_of",
      },
      existingEdges: [
        { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "adoptive_parent_of" },
        { sourceCharacterId: CAROL, targetCharacterId: BOB, type: "step_child_of" },
      ],
    });

    expect(findings).toEqual([]);
  });

  it("returns nothing for an adoptive candidate that would close a biological chain", () => {
    const findings = detectLineageCycleFindings({
      candidate: { sourceCharacterId: CAROL, targetCharacterId: ALICE, type: "adoptive_parent_of" },
      existingEdges: [
        { sourceCharacterId: ALICE, targetCharacterId: BOB, type: "biological_parent_of" },
        { sourceCharacterId: BOB, targetCharacterId: CAROL, type: "biological_parent_of" },
      ],
    });

    expect(findings).toEqual([]);
  });
});
