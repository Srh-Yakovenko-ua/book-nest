import type { CharacterGender, Nullable } from "@app/shared";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import {
  makeMaskedRelationshipEdge,
  makeRelationshipEdge,
  makeRelationshipGraphEdge,
  RELATIONSHIP_FIXTURE,
} from "./relationships.fixtures";
import { useRelationshipPairSides } from "./use-relationship-pair-sides";

type PairSidesInput = Parameters<ReturnType<typeof useRelationshipPairSides>>[0];

const { ciri, geralt } = RELATIONSHIP_FIXTURE;

const GERALT = { gender: "male", id: geralt.id } as const;

const CIRI = { gender: "female", id: ciri.id } as const;

const LABEL = {
  regent: "Король-регент",
  surprise: "Дитя Несподіванки",
  sworn: "Присяжні брати",
} as const;

const SIBLINGS = makeRelationshipGraphEdge({ directionality: "symmetric", type: "sibling_of" });

function pairSidesOf(input: PairSidesInput) {
  const { result } = renderHook(() => useRelationshipPairSides(), { wrapper });
  return result.current(input);
}

function parentEdge(labels: { sourceLabel?: Nullable<string>; targetLabel?: Nullable<string> }) {
  return makeRelationshipGraphEdge({ type: "biological_parent_of", ...labels });
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("useRelationshipPairSides roles", () => {
  it("names each side of a directed pair by its own role", () => {
    expect(pairSidesOf({ edge: parentEdge({}), first: GERALT, second: CIRI })).toEqual([
      { note: null, participantId: geralt.id, role: "Батько" },
      { note: null, participantId: ciri.id, role: "Донька" },
    ]);
  });

  it("keeps the sides in the order the participants are given", () => {
    expect(pairSidesOf({ edge: parentEdge({}), first: CIRI, second: GERALT })).toEqual([
      { note: null, participantId: ciri.id, role: "Донька" },
      { note: null, participantId: geralt.id, role: "Батько" },
    ]);
  });

  it.each<{ gender: Nullable<CharacterGender>; role: string }>([
    { gender: "female", role: "Донька" },
    { gender: "male", role: "Син" },
    { gender: null, role: "Дитина" },
  ])("names a $gender child by the matching role", ({ gender, role }) => {
    const [, child] = pairSidesOf({
      edge: parentEdge({}),
      first: GERALT,
      second: { gender, id: ciri.id },
    });

    expect(child).toMatchObject({ participantId: ciri.id, role });
  });

  it("gives neither side of a mutual pair a role", () => {
    expect(pairSidesOf({ edge: SIBLINGS, first: GERALT, second: CIRI })).toEqual([
      { note: null, participantId: geralt.id, role: null },
      { note: null, participantId: ciri.id, role: null },
    ]);
  });

  it("gives neither side of a custom pair a role", () => {
    const edge = makeRelationshipEdge({
      category: "custom",
      customType: LABEL.sworn,
      directionality: "symmetric",
      type: "custom",
    });

    expect(pairSidesOf({ edge, first: GERALT, second: CIRI })).toEqual([
      { note: null, participantId: geralt.id, role: null },
      { note: null, participantId: ciri.id, role: null },
    ]);
  });
});

describe("useRelationshipPairSides notes", () => {
  it("gives each side its own trimmed label as a note", () => {
    const edge = makeRelationshipEdge({
      sourceLabel: "  Названий батько  ",
      targetLabel: LABEL.surprise,
      type: "biological_parent_of",
    });

    expect(pairSidesOf({ edge, first: CIRI, second: GERALT })).toEqual([
      { note: LABEL.surprise, participantId: ciri.id, role: "Донька" },
      { note: "Названий батько", participantId: geralt.id, role: "Батько" },
    ]);
  });

  it.each<{ case: string; label: Nullable<string> }>([
    { case: "an empty label", label: "" },
    { case: "a blank label", label: "   " },
    { case: "no label", label: null },
  ])("leaves no note for $case", ({ label }) => {
    const [source] = pairSidesOf({
      edge: parentEdge({ sourceLabel: label }),
      first: GERALT,
      second: CIRI,
    });

    expect(source).toMatchObject({ note: null, role: "Батько" });
  });

  it("drops a label that repeats the side's role in another case", () => {
    const sides = pairSidesOf({
      edge: parentEdge({ sourceLabel: "БАТЬКО", targetLabel: "донька" }),
      first: GERALT,
      second: CIRI,
    });

    expect(sides).toEqual([
      { note: null, participantId: geralt.id, role: "Батько" },
      { note: null, participantId: ciri.id, role: "Донька" },
    ]);
  });

  it.each<{ case: string; edge: PairSidesInput["edge"]; title: string }>([
    {
      case: "a directed pair",
      edge: makeRelationshipGraphEdge({ type: "biological_parent_of" }),
      title: "батько та донька",
    },
    {
      case: "a mutual pair",
      edge: makeRelationshipGraphEdge({
        category: "social",
        directionality: "symmetric",
        type: "ally_of",
      }),
      title: "союзники",
    },
  ])("drops a label that repeats the title of $case", ({ edge, title }) => {
    const [source] = pairSidesOf({
      edge: { ...edge, sourceLabel: title },
      first: GERALT,
      second: CIRI,
    });

    expect(source.note).toBeNull();
  });

  it("drops a label that repeats the side's gendered type role on a pair without roles", () => {
    const sides = pairSidesOf({
      edge: { ...SIBLINGS, sourceLabel: "брат", targetLabel: "Сестра" },
      first: GERALT,
      second: CIRI,
    });

    expect(sides).toEqual([
      { note: null, participantId: geralt.id, role: null },
      { note: null, participantId: ciri.id, role: null },
    ]);
  });

  it("keeps a label on a pair without roles that is not the side's own type role", () => {
    const sides = pairSidesOf({
      edge: { ...SIBLINGS, sourceLabel: LABEL.regent, targetLabel: "брат" },
      first: GERALT,
      second: CIRI,
    });

    expect(sides).toEqual([
      { note: LABEL.regent, participantId: geralt.id, role: null },
      { note: "брат", participantId: ciri.id, role: null },
    ]);
  });

  it("keeps a label on a directed pair that names the type role but not the side's role", () => {
    const [, child] = pairSidesOf({
      edge: parentEdge({ targetLabel: "Мати" }),
      first: GERALT,
      second: CIRI,
    });

    expect(child).toEqual({ note: "Мати", participantId: ciri.id, role: "Донька" });
  });
});

describe("useRelationshipPairSides hidden type", () => {
  it.each<{ case: string; edge: PairSidesInput["edge"] }>([
    {
      case: "the type is hidden",
      edge: makeMaskedRelationshipEdge({
        sourceLabel: LABEL.regent,
        targetLabel: LABEL.surprise,
      }),
    },
    {
      case: "a graph edge hides the type it still names",
      edge: makeRelationshipGraphEdge({
        sourceLabel: LABEL.regent,
        targetLabel: LABEL.surprise,
        type: "biological_parent_of",
        typeHidden: true,
      }),
    },
    {
      case: "the type is unknown",
      edge: makeRelationshipGraphEdge({
        sourceLabel: LABEL.regent,
        targetLabel: LABEL.surprise,
        type: null,
      }),
    },
  ])("shows no role or note on either side when $case", ({ edge }) => {
    expect(pairSidesOf({ edge, first: GERALT, second: CIRI })).toEqual([
      { note: null, participantId: geralt.id, role: null },
      { note: null, participantId: ciri.id, role: null },
    ]);
  });
});
