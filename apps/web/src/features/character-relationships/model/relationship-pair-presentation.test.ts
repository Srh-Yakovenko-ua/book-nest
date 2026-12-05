import type { Nullable } from "@app/shared";

import { describe, expect, it } from "vitest";

import type { RelationshipPairEdge } from "./relationship-pair-presentation";

import {
  orderRelationshipParticipants,
  toRelationshipEdgeSideRoles,
  toRelationshipPairEdge,
  toRelationshipPairPresentation,
  toRelationshipRoleEdge,
} from "./relationship-pair-presentation";
import {
  makeRelationshipEdge,
  makeRelationshipGraphEdge,
  makeRelationshipParticipant,
} from "./relationships.fixtures";

const CHARACTER = {
  daughter: "d4d4d4d4-0000-4000-8000-000000000001",
  mother: "a3a3a3a3-0000-4000-8000-000000000002",
  rival: "b5b5b5b5-0000-4000-8000-000000000003",
} as const;

const PARTICIPANT = {
  daughter: { id: CHARACTER.daughter, name: "Rhaenyra Targaryen" },
  mother: { id: CHARACTER.mother, name: "Alicent Hightower" },
} as const;

function pairEdge(overrides: Partial<RelationshipPairEdge> = {}): RelationshipPairEdge {
  return {
    category: "family",
    customType: null,
    directionality: "directed",
    sourceId: CHARACTER.mother,
    targetId: CHARACTER.daughter,
    type: "biological_parent_of",
    typeHidden: false,
    ...overrides,
  };
}

describe("toRelationshipPairEdge", () => {
  it("keeps the participant ids of a graph edge and has no custom name", () => {
    const edge = makeRelationshipGraphEdge({
      category: "social",
      directionality: "directed",
      source: CHARACTER.mother,
      target: CHARACTER.rival,
      type: "distrusts",
    });

    expect(toRelationshipPairEdge(edge)).toEqual({
      category: "social",
      customType: null,
      directionality: "directed",
      sourceId: CHARACTER.mother,
      targetId: CHARACTER.rival,
      type: "distrusts",
      typeHidden: false,
    });
  });

  it("takes the participant ids and the custom name of a relationship edge", () => {
    const edge = makeRelationshipEdge({
      category: "custom",
      customType: "Присяжні брати",
      directionality: "symmetric",
      source: makeRelationshipParticipant({ id: CHARACTER.mother, name: "Мати" }),
      target: makeRelationshipParticipant({ id: CHARACTER.rival, name: "Суперниця" }),
      type: "custom",
    });

    expect(toRelationshipPairEdge(edge)).toEqual({
      category: "custom",
      customType: "Присяжні брати",
      directionality: "symmetric",
      sourceId: CHARACTER.mother,
      targetId: CHARACTER.rival,
      type: "custom",
      typeHidden: false,
    });
  });
});

describe("toRelationshipPairPresentation", () => {
  it.each<{ case: string; edge: RelationshipPairEdge }>([
    { case: "the type is hidden", edge: pairEdge({ typeHidden: true }) },
    { case: "the type is unknown", edge: pairEdge({ type: null }) },
  ])("hides the pair when $case", ({ edge }) => {
    expect(toRelationshipPairPresentation({ edge, firstId: CHARACTER.mother })).toEqual({
      kind: "hidden",
    });
  });

  it("titles a parent pair as parent and child when the parent comes first", () => {
    const presentation = toRelationshipPairPresentation({
      edge: pairEdge(),
      firstId: CHARACTER.mother,
    });

    expect(presentation).toEqual({
      category: "family",
      kind: "directedPair",
      roles: [
        {
          participantId: CHARACTER.mother,
          role: { kind: "type", type: "biological_parent_of" },
        },
        {
          participantId: CHARACTER.daughter,
          role: { kind: "type", type: "biological_child_of" },
        },
      ],
      titleType: "biological_parent_of",
      type: "biological_parent_of",
    });
  });

  it("titles a parent pair as child and parent when the child comes first", () => {
    const presentation = toRelationshipPairPresentation({
      edge: pairEdge(),
      firstId: CHARACTER.daughter,
    });

    expect(presentation).toEqual({
      category: "family",
      kind: "directedPair",
      roles: [
        {
          participantId: CHARACTER.daughter,
          role: { kind: "type", type: "biological_child_of" },
        },
        {
          participantId: CHARACTER.mother,
          role: { kind: "type", type: "biological_parent_of" },
        },
      ],
      titleType: "biological_child_of",
      type: "biological_parent_of",
    });
  });

  it("presents a symmetric type without roles", () => {
    const edge = pairEdge({
      category: "conflict",
      directionality: "symmetric",
      targetId: CHARACTER.rival,
      type: "enemy_of",
    });

    expect(toRelationshipPairPresentation({ edge, firstId: CHARACTER.mother })).toEqual({
      category: "conflict",
      kind: "symmetric",
      type: "enemy_of",
    });
  });

  it("presents a directed type without an inverse as one-way with a target side role", () => {
    const edge = pairEdge({ category: "social", targetId: CHARACTER.rival, type: "distrusts" });

    expect(toRelationshipPairPresentation({ edge, firstId: CHARACTER.mother })).toEqual({
      category: "social",
      kind: "directedOneWay",
      roles: [
        { participantId: CHARACTER.mother, role: { kind: "type", type: "distrusts" } },
        { participantId: CHARACTER.rival, role: { kind: "targetSide", type: "distrusts" } },
      ],
      type: "distrusts",
    });
  });

  it("names a custom pair by its trimmed custom name", () => {
    const edge = pairEdge({
      category: "custom",
      customType: "  Присяжні брати  ",
      directionality: "symmetric",
      type: "custom",
    });

    expect(toRelationshipPairPresentation({ edge, firstId: CHARACTER.mother })).toEqual({
      category: "custom",
      directionality: "symmetric",
      kind: "custom",
      name: "Присяжні брати",
    });
  });

  it.each<{ case: string; customType: RelationshipPairEdge["customType"] }>([
    { case: "empty", customType: "" },
    { case: "blank", customType: "   " },
    { case: "missing", customType: null },
  ])("leaves a custom pair unnamed when the custom name is $case", ({ customType }) => {
    const edge = pairEdge({ category: "romantic", customType, type: "custom" });

    expect(toRelationshipPairPresentation({ edge, firstId: CHARACTER.mother })).toEqual({
      category: "romantic",
      directionality: "directed",
      kind: "custom",
      name: null,
    });
  });
});

describe("orderRelationshipParticipants", () => {
  it("puts the other participant first when the profile character is the source", () => {
    const order = orderRelationshipParticipants<{ id: string; name: string }>({
      focusCharacterId: CHARACTER.mother,
      source: PARTICIPANT.mother,
      target: PARTICIPANT.daughter,
    });

    expect(order).toEqual([PARTICIPANT.daughter, PARTICIPANT.mother]);
  });

  it.each<{ case: string; focusCharacterId: Nullable<string> }>([
    { case: "the profile character is the target", focusCharacterId: CHARACTER.daughter },
    { case: "no profile character is in focus", focusCharacterId: null },
  ])("keeps the source first when $case", ({ focusCharacterId }) => {
    const order = orderRelationshipParticipants<{ id: string; name: string }>({
      focusCharacterId,
      source: PARTICIPANT.mother,
      target: PARTICIPANT.daughter,
    });

    expect(order).toEqual([PARTICIPANT.mother, PARTICIPANT.daughter]);
  });
});

describe("toRelationshipEdgeSideRoles", () => {
  it("gives the source its type and the target the inverse type, in the given order", () => {
    const roles = toRelationshipEdgeSideRoles({
      edge: pairEdge({ type: "step_parent_of" }),
      firstId: CHARACTER.mother,
    });

    expect(roles).toEqual([
      { participantId: CHARACTER.mother, role: { kind: "type", type: "step_parent_of" } },
      { participantId: CHARACTER.daughter, role: { kind: "type", type: "step_child_of" } },
    ]);
  });

  it("puts the target side first when the target is the first participant", () => {
    const roles = toRelationshipEdgeSideRoles({
      edge: pairEdge({ type: "step_parent_of" }),
      firstId: CHARACTER.daughter,
    });

    expect(roles).toEqual([
      { participantId: CHARACTER.daughter, role: { kind: "type", type: "step_child_of" } },
      { participantId: CHARACTER.mother, role: { kind: "type", type: "step_parent_of" } },
    ]);
  });

  it("gives the target of a one-way type its target-side role", () => {
    const roles = toRelationshipEdgeSideRoles({
      edge: pairEdge({ category: "social", targetId: CHARACTER.rival, type: "distrusts" }),
      firstId: CHARACTER.mother,
    });

    expect(roles).toEqual([
      { participantId: CHARACTER.mother, role: { kind: "type", type: "distrusts" } },
      { participantId: CHARACTER.rival, role: { kind: "targetSide", type: "distrusts" } },
    ]);
  });

  it("gives both sides of a symmetric type the same role", () => {
    const roles = toRelationshipEdgeSideRoles({
      edge: pairEdge({ directionality: "symmetric", type: "sibling_of" }),
      firstId: CHARACTER.mother,
    });

    expect(roles).toEqual([
      { participantId: CHARACTER.mother, role: { kind: "type", type: "sibling_of" } },
      { participantId: CHARACTER.daughter, role: { kind: "type", type: "sibling_of" } },
    ]);
  });

  it("gives only the source of a directed custom type its trimmed name", () => {
    const roles = toRelationshipEdgeSideRoles({
      edge: pairEdge({ category: "custom", customType: "  Сюзерен  ", type: "custom" }),
      firstId: CHARACTER.daughter,
    });

    expect(roles).toEqual([
      { participantId: CHARACTER.daughter, role: null },
      { participantId: CHARACTER.mother, role: { kind: "custom", name: "Сюзерен" } },
    ]);
  });

  it("gives both sides of a symmetric custom type its name", () => {
    const roles = toRelationshipEdgeSideRoles({
      edge: pairEdge({
        category: "custom",
        customType: "Присяжні сестри",
        directionality: "symmetric",
        type: "custom",
      }),
      firstId: CHARACTER.mother,
    });

    expect(roles).toEqual([
      { participantId: CHARACTER.mother, role: { kind: "custom", name: "Присяжні сестри" } },
      { participantId: CHARACTER.daughter, role: { kind: "custom", name: "Присяжні сестри" } },
    ]);
  });

  it("leaves a custom role unnamed when the custom name is blank", () => {
    const [source] = toRelationshipEdgeSideRoles({
      edge: pairEdge({ category: "custom", customType: "   ", type: "custom" }),
      firstId: CHARACTER.mother,
    });

    expect(source).toEqual({
      participantId: CHARACTER.mother,
      role: { kind: "custom", name: null },
    });
  });

  it.each<{ case: string; edge: RelationshipPairEdge }>([
    { case: "the type is hidden", edge: pairEdge({ type: "step_parent_of", typeHidden: true }) },
    { case: "the type is unknown", edge: pairEdge({ type: null }) },
  ])("gives neither side a role when $case", ({ edge }) => {
    expect(toRelationshipEdgeSideRoles({ edge, firstId: CHARACTER.mother })).toEqual([
      { participantId: CHARACTER.mother, role: null },
      { participantId: CHARACTER.daughter, role: null },
    ]);
  });
});

describe("toRelationshipRoleEdge", () => {
  it("keeps the legacy labels of a relationship edge next to its pair fields", () => {
    const edge = makeRelationshipEdge({
      source: makeRelationshipParticipant(PARTICIPANT.mother),
      sourceLabel: "Королева",
      target: makeRelationshipParticipant(PARTICIPANT.daughter),
      targetLabel: "Принцеса",
      type: "step_parent_of",
    });

    expect(toRelationshipRoleEdge(edge)).toEqual({
      category: "family",
      customType: null,
      directionality: "directed",
      sourceId: CHARACTER.mother,
      sourceLabel: "Королева",
      targetId: CHARACTER.daughter,
      targetLabel: "Принцеса",
      type: "step_parent_of",
      typeHidden: false,
    });
  });

  it("keeps the legacy labels of a graph edge next to its pair fields", () => {
    const edge = makeRelationshipGraphEdge({
      source: CHARACTER.mother,
      sourceLabel: "Королева",
      target: CHARACTER.daughter,
      targetLabel: null,
      type: "step_parent_of",
      typeHidden: true,
    });

    expect(toRelationshipRoleEdge(edge)).toEqual({
      category: "family",
      customType: null,
      directionality: "directed",
      sourceId: CHARACTER.mother,
      sourceLabel: "Королева",
      targetId: CHARACTER.daughter,
      targetLabel: null,
      type: "step_parent_of",
      typeHidden: true,
    });
  });
});
