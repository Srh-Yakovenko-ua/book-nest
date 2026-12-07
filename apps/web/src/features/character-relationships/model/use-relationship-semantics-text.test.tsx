import type { Nullable, RelationshipType } from "@app/shared";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import type {
  CreateOrientation,
  RelationshipCreateDraft,
  RelationshipCreateSemantics,
} from "./relationship-create-semantics";
import type { RelationshipParticipant } from "./relationship-form-schema";

import {
  toCreateRelationshipRequest,
  toRelationshipCreateSemantics,
} from "./relationship-create-semantics";
import { relationshipBookStateDefaults } from "./relationship-form-input";
import { RELATIONSHIP_FIXTURE } from "./relationships.fixtures";
import { useRelationshipSemanticsText } from "./use-relationship-semantics-text";

type DraftChange = Partial<RelationshipCreateDraft>;

const TARGARYEN_COURT = {
  aegon: {
    avatarUrl: null,
    gender: "male",
    id: "c3c3c3c3-0000-4000-8000-000000000013",
    name: "Aegon I Targaryen",
  },
  alicent: {
    avatarUrl: null,
    gender: "female",
    id: "b2b2b2b2-0000-4000-8000-000000000012",
    name: "Alicent Hightower",
  },
  nettles: {
    avatarUrl: null,
    gender: "unknown",
    id: "d4d4d4d4-0000-4000-8000-000000000014",
    name: "Nettles",
  },
  rhaenyra: {
    avatarUrl: null,
    gender: "female",
    id: "a1a1a1a1-0000-4000-8000-000000000011",
    name: "Rhaenyra Targaryen",
  },
} as const satisfies Record<string, RelationshipParticipant>;

const { aegon, alicent, nettles, rhaenyra } = TARGARYEN_COURT;

const TEXT = {
  aegonAncestor: "Aegon I Targaryen є предком Rhaenyra Targaryen",
  aegonStepfather: "Aegon I Targaryen є вітчимом Rhaenyra Targaryen",
  alicentDistrusts: "Alicent Hightower не довіряє Rhaenyra Targaryen",
  alicentStepmother: "Alicent Hightower є мачухою Rhaenyra Targaryen",
  ancestorQuestion: "Хто є предком?",
  brotherAndSister: "Aegon I Targaryen і Rhaenyra Targaryen — брат і сестра",
  distrustsQuestion: "Хто не довіряє?",
  nettlesStepParent: "Nettles є вітчимом чи мачухою Rhaenyra Targaryen",
  rhaenyraAncestor: "Rhaenyra Targaryen є предком Aegon I Targaryen",
  rhaenyraDistrusts: "Rhaenyra Targaryen не довіряє Alicent Hightower",
  rhaenyraSuzerain: "Rhaenyra Targaryen — «Сюзерен» щодо Alicent Hightower",
  siblingsOfUnknownGender: "Nettles і Aegon I Targaryen — брати чи сестри",
  sisterAndBrother: "Rhaenyra Targaryen і Aegon I Targaryen — сестра і брат",
  sisters: "Rhaenyra Targaryen і Alicent Hightower — сестри",
  suzerainQuestion: "Хто з них — «Сюзерен»?",
  swornSisters: "Rhaenyra Targaryen і Alicent Hightower — «Присяжні сестри»",
} as const;

function semanticsOf(
  change: DraftChange,
  orientation: Nullable<CreateOrientation>,
): RelationshipCreateSemantics {
  const semantics = toRelationshipCreateSemantics({
    draft: {
      bookId: RELATIONSHIP_FIXTURE.book.id,
      customType: "",
      directionality: "directed",
      source: aegon,
      target: rhaenyra,
      type: "ancestor_of",
      ...change,
    },
    orientation,
  });
  if (semantics === null) throw new Error("The draft is incomplete");
  return semantics;
}

function semanticsText() {
  const { result } = renderHook(() => useRelationshipSemanticsText(), { wrapper });
  return result.current;
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("useRelationshipSemanticsText question", () => {
  it.each<{ customName: string; text: string; type: RelationshipType }>([
    { customName: "", text: TEXT.ancestorQuestion, type: "ancestor_of" },
    { customName: "", text: TEXT.distrustsQuestion, type: "distrusts" },
    { customName: "Сюзерен", text: TEXT.suzerainQuestion, type: "custom" },
  ])("asks «$text» for a $type draft", ({ customName, text, type }) => {
    expect(semanticsText().question({ customName, type })).toBe(text);
  });
});

describe("useRelationshipSemanticsText ancestor summary", () => {
  it.each<{
    change: DraftChange;
    chosen: RelationshipParticipant;
    orientation: CreateOrientation;
    other: RelationshipParticipant;
    side: string;
    text: string;
  }>([
    {
      change: {},
      chosen: aegon,
      orientation: "forward",
      other: rhaenyra,
      side: "A",
      text: TEXT.aegonAncestor,
    },
    {
      change: { source: rhaenyra, target: aegon },
      chosen: aegon,
      orientation: "reverse",
      other: rhaenyra,
      side: "B",
      text: TEXT.aegonAncestor,
    },
    {
      change: {},
      chosen: rhaenyra,
      orientation: "reverse",
      other: aegon,
      side: "B",
      text: TEXT.rhaenyraAncestor,
    },
  ])(
    "reads «$text» for the person chosen on side $side and saves that person as the ancestor",
    ({ change, chosen, orientation, other, text }) => {
      const semantics = semanticsOf(change, orientation);
      const request = toCreateRelationshipRequest({
        allowFamilyCycle: false,
        bookState: relationshipBookStateDefaults(null),
        semantics,
      });

      expect(semanticsText().summary(semantics)).toBe(text);
      expect(request).toMatchObject({
        sourceCharacterId: chosen.id,
        targetCharacterId: other.id,
        type: "ancestor_of",
      });
    },
  );
});

describe("useRelationshipSemanticsText directed summary", () => {
  it.each<{ change: DraftChange; name: string; orientation: CreateOrientation; text: string }>([
    {
      change: { source: rhaenyra, target: alicent, type: "distrusts" },
      name: "says Rhaenyra distrusts Alicent when Rhaenyra is chosen",
      orientation: "forward",
      text: TEXT.rhaenyraDistrusts,
    },
    {
      change: { source: rhaenyra, target: alicent, type: "distrusts" },
      name: "says Alicent distrusts Rhaenyra when Alicent is chosen",
      orientation: "reverse",
      text: TEXT.alicentDistrusts,
    },
    {
      change: { customType: "  Сюзерен ", source: rhaenyra, target: alicent, type: "custom" },
      name: "quotes the typed name of a directed custom type",
      orientation: "forward",
      text: TEXT.rhaenyraSuzerain,
    },
  ])("$name", ({ change, orientation, text }) => {
    expect(semanticsText().summary(semanticsOf(change, orientation))).toBe(text);
  });

  it.each<{ gender: string; source: RelationshipParticipant; text: string }>([
    { gender: "female", source: alicent, text: TEXT.alicentStepmother },
    { gender: "male", source: aegon, text: TEXT.aegonStepfather },
    { gender: "unknown", source: nettles, text: TEXT.nettlesStepParent },
  ])("words the step parent of a $gender source as «$text»", ({ source, text }) => {
    expect(
      semanticsText().summary(
        semanticsOf({ source, target: rhaenyra, type: "step_parent_of" }, "forward"),
      ),
    ).toBe(text);
  });
});

describe("useRelationshipSemanticsText pair summary", () => {
  it.each<{ first: RelationshipParticipant; second: RelationshipParticipant; text: string }>([
    { first: rhaenyra, second: aegon, text: TEXT.sisterAndBrother },
    { first: aegon, second: rhaenyra, text: TEXT.brotherAndSister },
    { first: rhaenyra, second: alicent, text: TEXT.sisters },
    { first: nettles, second: aegon, text: TEXT.siblingsOfUnknownGender },
  ])("sums up a sibling pair as «$text» with participant A first", ({ first, second, text }) => {
    expect(
      semanticsText().summary(
        semanticsOf({ source: first, target: second, type: "sibling_of" }, null),
      ),
    ).toBe(text);
  });

  it("quotes the typed name of a symmetric custom type", () => {
    const semantics = semanticsOf(
      {
        customType: "Присяжні сестри",
        directionality: "symmetric",
        source: rhaenyra,
        target: alicent,
        type: "custom",
      },
      null,
    );

    expect(semanticsText().summary(semantics)).toBe(TEXT.swornSisters);
  });
});
