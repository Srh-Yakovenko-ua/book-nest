import type { CatalogRelationshipType, Nullable, RelationshipType } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CreateOrientation } from "./relationship-create-semantics";
import type { RelationshipEditTypePick } from "./relationship-edit-type";

import {
  toRelationshipEditOrientation,
  toRelationshipEditOrientations,
  toRelationshipEditPairType,
  toRelationshipEditRoleType,
  toRelationshipEditTypePick,
} from "./relationship-edit-type";

type PairRoleCase = {
  forward: CatalogRelationshipType;
  reverse: CatalogRelationshipType;
  stored: CatalogRelationshipType;
};

type TypePickCase = {
  current: Nullable<RelationshipType>;
  name: string;
  pick: RelationshipEditTypePick;
  picked: CatalogRelationshipType;
  stored: Nullable<RelationshipType>;
};

describe("toRelationshipEditTypePick", () => {
  it.each<TypePickCase>([
    {
      current: "ward_of",
      name: "keeps a stored inverse member when its own group is picked again",
      pick: { kind: "unchanged" },
      picked: "guardian_of",
      stored: "ward_of",
    },
    {
      current: "ward_of",
      name: "keeps the role the author chose when the same group is picked again",
      pick: { kind: "unchanged" },
      picked: "guardian_of",
      stored: "guardian_of",
    },
    {
      current: "mentor_of",
      name: "restores the stored inverse member with its role on a return to the stored group",
      pick: { kind: "changed", role: "answered", type: "ward_of" },
      picked: "guardian_of",
      stored: "ward_of",
    },
    {
      current: "custom",
      name: "restores the stored inverse member after a detour through a custom type",
      pick: { kind: "changed", role: "answered", type: "ward_of" },
      picked: "guardian_of",
      stored: "ward_of",
    },
    {
      current: "guardian_of",
      name: "asks for the role when the author picks a new group with an inverse",
      pick: { kind: "changed", role: "pending", type: "mentor_of" },
      picked: "mentor_of",
      stored: "guardian_of",
    },
    {
      current: "custom",
      name: "asks for the role when a custom relationship moves to a group with an inverse",
      pick: { kind: "changed", role: "pending", type: "guardian_of" },
      picked: "guardian_of",
      stored: "custom",
    },
    {
      current: "guardian_of",
      name: "answers the role at once for a one-way type",
      pick: { kind: "changed", role: "answered", type: "unrequited_love_for" },
      picked: "unrequited_love_for",
      stored: "guardian_of",
    },
    {
      current: "guardian_of",
      name: "answers the role at once for a symmetric type",
      pick: { kind: "changed", role: "answered", type: "sibling_of" },
      picked: "sibling_of",
      stored: "guardian_of",
    },
  ])("R03 $name", ({ current, pick, picked, stored }) => {
    expect(toRelationshipEditTypePick({ current, picked, stored })).toEqual(pick);
  });
});

describe("toRelationshipEditPairType", () => {
  it.each<PairRoleCase>([
    { forward: "guardian_of", reverse: "ward_of", stored: "guardian_of" },
    { forward: "guardian_of", reverse: "ward_of", stored: "ward_of" },
    { forward: "mentor_of", reverse: "pupil_of", stored: "pupil_of" },
    { forward: "betrayed", reverse: "betrayed_by", stored: "betrayed" },
  ])(
    "R03 turns $stored into $forward forward and $reverse in reverse",
    ({ forward, reverse, stored }) => {
      expect({
        forward: toRelationshipEditPairType({ orientation: "forward", type: stored }),
        reverse: toRelationshipEditPairType({ orientation: "reverse", type: stored }),
      }).toEqual({ forward, reverse });
    },
  );

  it.each<Nullable<RelationshipType>>(["unrequited_love_for", "sibling_of", "custom", null])(
    "R03 offers no reverse role for %s",
    (type) => {
      expect(toRelationshipEditPairType({ orientation: "reverse", type })).toBeNull();
    },
  );
});

describe("toRelationshipEditOrientation", () => {
  it.each<{ orientation: CreateOrientation; type: Nullable<RelationshipType> }>([
    { orientation: "reverse", type: "ward_of" },
    { orientation: "reverse", type: "pupil_of" },
    { orientation: "forward", type: "guardian_of" },
    { orientation: "forward", type: "unrequited_love_for" },
    { orientation: "forward", type: "sibling_of" },
    { orientation: "forward", type: "custom" },
    { orientation: "forward", type: null },
  ])("R03 answers the role of a stored $type as $orientation", ({ orientation, type }) => {
    expect(toRelationshipEditOrientation(type)).toBe(orientation);
  });
});

describe("toRelationshipEditOrientations", () => {
  it.each<RelationshipType>(["guardian_of", "ward_of", "pupil_of"])(
    "R03 offers both roles for %s",
    (type) => {
      expect(toRelationshipEditOrientations(type)).toEqual(["forward", "reverse"]);
    },
  );

  it.each<RelationshipType>(["unrequited_love_for", "opposes", "custom", "sibling_of"])(
    "R03 offers no role choice for %s",
    (type) => {
      expect(toRelationshipEditOrientations(type)).toEqual(["forward"]);
    },
  );
});

describe("toRelationshipEditRoleType", () => {
  it.each<{ group: RelationshipType; type: RelationshipType }>([
    { group: "guardian_of", type: "ward_of" },
    { group: "mentor_of", type: "pupil_of" },
    { group: "guardian_of", type: "guardian_of" },
    { group: "sibling_of", type: "sibling_of" },
    { group: "custom", type: "custom" },
  ])("R03 shows a stored $type inside the $group group", ({ group, type }) => {
    expect(toRelationshipEditRoleType(type)).toBe(group);
  });
});
