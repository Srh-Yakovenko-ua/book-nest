import type { CharacterGraphEdgeView } from "@app/shared";

import { describe, expect, it } from "vitest";

import { makeRelationshipGraphEdge } from "../relationships.fixtures";
import { toGraphPathStep } from "./graph-path-step";

const AEMMA = "a1a1a1a1-0000-4000-8000-000000000001";
const RHAENYRA = "b2b2b2b2-0000-4000-8000-000000000002";

const WALK = {
  fromAemma: { fromId: AEMMA, toId: RHAENYRA },
  fromRhaenyra: { fromId: RHAENYRA, toId: AEMMA },
} as const;

function parentEdge(overrides: Partial<CharacterGraphEdgeView> = {}): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({
    directionality: "directed",
    source: AEMMA,
    target: RHAENYRA,
    type: "biological_parent_of",
    ...overrides,
  });
}

function spouseEdge(overrides: Partial<CharacterGraphEdgeView> = {}): CharacterGraphEdgeView {
  return makeRelationshipGraphEdge({
    directionality: "symmetric",
    source: AEMMA,
    target: RHAENYRA,
    type: "spouse_of",
    ...overrides,
  });
}

describe("toGraphPathStep", () => {
  describe("a directed relationship with a role for the previous character", () => {
    it("names the source's role when the step leaves from the source", () => {
      expect(
        toGraphPathStep({
          edge: parentEdge({ sourceLabel: "мати", targetLabel: "донька" }),
          ...WALK.fromAemma,
        }),
      ).toEqual({ direction: "none", label: { kind: "role", text: "мати" } });
    });

    it("names the target's role when the step leaves from the target", () => {
      expect(
        toGraphPathStep({
          edge: parentEdge({ sourceLabel: "мати", targetLabel: "донька" }),
          ...WALK.fromRhaenyra,
        }),
      ).toEqual({ direction: "none", label: { kind: "role", text: "донька" } });
    });

    it("trims the role", () => {
      expect(
        toGraphPathStep({ edge: parentEdge({ sourceLabel: "  мати " }), ...WALK.fromAemma }),
      ).toEqual({ direction: "none", label: { kind: "role", text: "мати" } });
    });
  });

  describe("a directed relationship without a role for the previous character", () => {
    it("falls back to the type against the arrow instead of the source's role", () => {
      expect(
        toGraphPathStep({
          edge: parentEdge({ sourceLabel: "мати", targetLabel: null }),
          ...WALK.fromRhaenyra,
        }),
      ).toEqual({ direction: "against", label: { kind: "type" } });
    });

    it("falls back to the type along the arrow instead of the target's role", () => {
      expect(
        toGraphPathStep({
          edge: parentEdge({ sourceLabel: null, targetLabel: "донька" }),
          ...WALK.fromAemma,
        }),
      ).toEqual({ direction: "along", label: { kind: "type" } });
    });

    it("shows the type along the arrow when neither side has a label", () => {
      expect(toGraphPathStep({ edge: parentEdge(), ...WALK.fromAemma })).toEqual({
        direction: "along",
        label: { kind: "type" },
      });
    });

    it("shows the type against the arrow when neither side has a label", () => {
      expect(toGraphPathStep({ edge: parentEdge(), ...WALK.fromRhaenyra })).toEqual({
        direction: "against",
        label: { kind: "type" },
      });
    });

    it("treats a blank source label as no role", () => {
      expect(
        toGraphPathStep({ edge: parentEdge({ sourceLabel: "  " }), ...WALK.fromAemma }),
      ).toEqual({ direction: "along", label: { kind: "type" } });
    });

    it("treats a blank target label as no role", () => {
      expect(
        toGraphPathStep({ edge: parentEdge({ targetLabel: "  " }), ...WALK.fromRhaenyra }),
      ).toEqual({ direction: "against", label: { kind: "type" } });
    });
  });

  describe("a symmetric relationship", () => {
    it.each([
      { side: "source", walk: WALK.fromAemma },
      { side: "target", walk: WALK.fromRhaenyra },
    ])("shows the mutual type from the $side when there is no label", ({ walk }) => {
      expect(toGraphPathStep({ edge: spouseEdge(), ...walk })).toEqual({
        direction: "symmetric",
        label: { kind: "type" },
      });
    });

    it.each([
      { role: "дружина", side: "source", walk: WALK.fromAemma },
      { role: "наречена", side: "target", walk: WALK.fromRhaenyra },
    ])("names the role of the previous character from the $side", ({ role, walk }) => {
      expect(
        toGraphPathStep({
          edge: spouseEdge({ sourceLabel: "дружина", targetLabel: "наречена" }),
          ...walk,
        }),
      ).toEqual({ direction: "symmetric", label: { kind: "role", text: role } });
    });
  });

  it("keeps the type but not the direction when the directionality is unknown", () => {
    expect(
      toGraphPathStep({ edge: parentEdge({ directionality: null }), ...WALK.fromAemma }),
    ).toEqual({ direction: "unknown", label: { kind: "type" } });
  });

  describe("a relationship the reader may not see yet", () => {
    it.each([
      { overrides: { typeHidden: true }, reason: "the type is a spoiler" },
      { overrides: { type: null }, reason: "the type is missing" },
    ])("hides the label and the direction when $reason", ({ overrides }) => {
      expect(
        toGraphPathStep({
          edge: parentEdge({ sourceLabel: "мати", targetLabel: "донька", ...overrides }),
          ...WALK.fromAemma,
        }),
      ).toEqual({ direction: "unknown", label: { kind: "hidden" } });
    });
  });
});
