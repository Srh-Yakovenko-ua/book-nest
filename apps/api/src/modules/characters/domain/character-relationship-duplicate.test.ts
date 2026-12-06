import type {
  RelationshipDuplicateCandidate,
  RelationshipIdentity,
  RelationshipType,
} from "@app/shared";

import { duplicateCandidateTypes, isDuplicateRelationship } from "@app/shared";
import { describe, expect, it } from "vitest";

const ALICE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const BOB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAROL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function candidate(
  edge: Omit<RelationshipDuplicateCandidate, "customType" | "id"> & { customType?: string },
): RelationshipDuplicateCandidate {
  return { ...edge, customType: edge.customType ?? null, id: "existing" };
}

function identity(
  edge: Omit<RelationshipIdentity, "normalizedCustomType"> & { normalizedCustomType?: string },
): RelationshipIdentity {
  return { ...edge, normalizedCustomType: edge.normalizedCustomType ?? null };
}

describe("duplicateCandidateTypes", () => {
  it("adds the catalog inverse of a directed type", () => {
    expect(duplicateCandidateTypes("step_parent_of")).toEqual(["step_parent_of", "step_child_of"]);
  });

  it.each<RelationshipType>(["friend_of", "distrusts", "custom"])(
    "returns only %s itself when it has no distinct inverse",
    (type) => {
      expect(duplicateCandidateTypes(type)).toEqual([type]);
    },
  );
});

describe("isDuplicateRelationship for a directed type with an inverse", () => {
  const stepParent = identity({
    directionality: "directed",
    sourceCharacterId: ALICE,
    targetCharacterId: BOB,
    type: "step_parent_of",
  });

  it("matches the same source, target and type", () => {
    const existing = candidate({
      directionality: "directed",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "step_parent_of",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: stepParent })).toBe(true);
  });

  it("matches the inverse type stored in the opposite direction", () => {
    const existing = candidate({
      directionality: "directed",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type: "step_child_of",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: stepParent })).toBe(true);
  });

  it("does not match the inverse type stored in the same direction", () => {
    const existing = candidate({
      directionality: "directed",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "step_child_of",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: stepParent })).toBe(false);
  });

  it("does not match the same type stored in the opposite direction", () => {
    const existing = candidate({
      directionality: "directed",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type: "step_parent_of",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: stepParent })).toBe(false);
  });
});

describe("isDuplicateRelationship for a one-way directed type", () => {
  const distrust = identity({
    directionality: "directed",
    sourceCharacterId: ALICE,
    targetCharacterId: BOB,
    type: "distrusts",
  });

  it("matches the same direction", () => {
    const existing = candidate({
      directionality: "directed",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "distrusts",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: distrust })).toBe(true);
  });

  it("does not match the reversed direction", () => {
    const existing = candidate({
      directionality: "directed",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type: "distrusts",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: distrust })).toBe(false);
  });
});

describe("isDuplicateRelationship for a symmetric type", () => {
  const friendship = identity({
    directionality: "symmetric",
    sourceCharacterId: ALICE,
    targetCharacterId: BOB,
    type: "friend_of",
  });

  it("matches the same type stored in the reversed order", () => {
    const existing = candidate({
      directionality: "symmetric",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type: "friend_of",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: friendship })).toBe(true);
  });

  it("does not match another symmetric type between the same pair", () => {
    const existing = candidate({
      directionality: "symmetric",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "enemy_of",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: friendship })).toBe(false);
  });

  it("does not match the same type between another pair", () => {
    const existing = candidate({
      directionality: "symmetric",
      sourceCharacterId: ALICE,
      targetCharacterId: CAROL,
      type: "friend_of",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: friendship })).toBe(false);
  });
});

describe("isDuplicateRelationship for a custom type", () => {
  const directedRivalry = identity({
    directionality: "directed",
    normalizedCustomType: "sworn rival",
    sourceCharacterId: ALICE,
    targetCharacterId: BOB,
    type: "custom",
  });

  it("matches the same normalized name in the same direction", () => {
    const existing = candidate({
      customType: "  Sworn   RIVAL ",
      directionality: "directed",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "custom",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: directedRivalry })).toBe(true);
  });

  it("does not match the same directed name in the reversed direction", () => {
    const existing = candidate({
      customType: "sworn rival",
      directionality: "directed",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type: "custom",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: directedRivalry })).toBe(false);
  });

  it("matches the reversed direction when the existing edge is symmetric", () => {
    const existing = candidate({
      customType: "Sworn rival",
      directionality: "symmetric",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type: "custom",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: directedRivalry })).toBe(true);
  });

  it("matches the reversed direction when the new edge is symmetric", () => {
    const symmetricRivalry = identity({
      directionality: "symmetric",
      normalizedCustomType: "sworn rival",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "custom",
    });
    const existing = candidate({
      customType: "Sworn rival",
      directionality: "directed",
      sourceCharacterId: BOB,
      targetCharacterId: ALICE,
      type: "custom",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: symmetricRivalry })).toBe(true);
  });

  it("does not match a different name between the same pair", () => {
    const existing = candidate({
      customType: "Blood oath",
      directionality: "directed",
      sourceCharacterId: ALICE,
      targetCharacterId: BOB,
      type: "custom",
    });

    expect(isDuplicateRelationship({ candidate: existing, identity: directedRivalry })).toBe(false);
  });
});
