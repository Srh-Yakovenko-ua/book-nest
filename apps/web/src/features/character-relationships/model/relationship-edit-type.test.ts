import type { CatalogRelationshipType, Nullable, RelationshipType } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { CreateOrientation } from "./relationship-create-semantics";
import type {
  RelationshipEditRoleChange,
  RelationshipEditTypePick,
} from "./relationship-edit-type";

import {
  toRelationshipEditCustomRole,
  toRelationshipEditOrientation,
  toRelationshipEditRoleChange,
  toRelationshipEditRoleType,
  toRelationshipEditTypePick,
} from "./relationship-edit-type";

type RoleChangeCase = {
  change: RelationshipEditRoleChange;
  orientation: CreateOrientation;
  storedSourceId: string;
  type: RelationshipType;
};

type TypePickCase = {
  current: Nullable<RelationshipType>;
  name: string;
  pick: RelationshipEditTypePick;
  picked: CatalogRelationshipType;
  stored: Nullable<RelationshipType>;
};

const PARTICIPANTS = { sourceCharacterId: "geralt", targetCharacterId: "ciri" };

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
      name: "asks for the role of a new one-way type",
      pick: { kind: "changed", role: "pending", type: "unrequited_love_for" },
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

describe("toRelationshipEditRoleChange", () => {
  it.each<RoleChangeCase>([
    {
      change: { kind: "type", type: "ward_of" },
      orientation: "reverse",
      storedSourceId: "geralt",
      type: "guardian_of",
    },
    {
      change: { kind: "type", type: "guardian_of" },
      orientation: "forward",
      storedSourceId: "geralt",
      type: "ward_of",
    },
    {
      change: { kind: "type", type: "guardian_of" },
      orientation: "reverse",
      storedSourceId: "ciri",
      type: "ward_of",
    },
    {
      change: { kind: "source", sourceCharacterId: "ciri" },
      orientation: "reverse",
      storedSourceId: "geralt",
      type: "unrequited_love_for",
    },
    {
      change: { kind: "source", sourceCharacterId: "geralt" },
      orientation: "forward",
      storedSourceId: "ciri",
      type: "custom",
    },
  ])(
    "turns $type to $orientation from a source stored as $storedSourceId",
    ({ change, orientation, storedSourceId, type }) => {
      expect(
        toRelationshipEditRoleChange({
          orientation,
          participants: PARTICIPANTS,
          storedSourceId,
          type,
        }),
      ).toEqual(change);
    },
  );
});

describe("toRelationshipEditOrientation", () => {
  it.each<{ orientation: CreateOrientation; source: string; type: Nullable<RelationshipType> }>([
    { orientation: "reverse", source: "geralt", type: "ward_of" },
    { orientation: "forward", source: "ciri", type: "ward_of" },
    { orientation: "forward", source: "geralt", type: "guardian_of" },
    { orientation: "reverse", source: "ciri", type: "guardian_of" },
    { orientation: "forward", source: "geralt", type: "unrequited_love_for" },
    { orientation: "reverse", source: "ciri", type: "unrequited_love_for" },
    { orientation: "forward", source: "geralt", type: "sibling_of" },
    { orientation: "forward", source: "geralt", type: "custom" },
    { orientation: "forward", source: "geralt", type: null },
  ])("R03 reads $type from $source as $orientation", ({ orientation, source, type }) => {
    expect(
      toRelationshipEditOrientation({
        participants: PARTICIPANTS,
        sourceCharacterId: source,
        type,
      }),
    ).toBe(orientation);
  });
});

describe("toRelationshipEditCustomRole", () => {
  it.each([
    { directionality: "directed", role: "pending", storedType: "guardian_of" },
    { directionality: "directed", role: "answered", storedType: "custom" },
    { directionality: "symmetric", role: "answered", storedType: "sibling_of" },
  ] as const)(
    "leaves the role $role for a $directionality custom type over $storedType",
    ({ directionality, role, storedType }) => {
      expect(toRelationshipEditCustomRole({ directionality, storedType })).toBe(role);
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
