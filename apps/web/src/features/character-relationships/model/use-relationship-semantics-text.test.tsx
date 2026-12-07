import type { Nullable, RelationshipType } from "@app/shared";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";
import { renderWithProviders, screen } from "@/test-utils";

import type {
  CreateOrientation,
  RelationshipCreateDraft,
  RelationshipCreateSemantics,
} from "./relationship-create-semantics";
import type { RelationshipParticipant } from "./relationship-form-schema";
import type { RelationshipCreateKinSides } from "./use-relationship-semantics-text";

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
  aegonMentor: "Aegon I Targaryen є наставником Rhaenyra Targaryen",
  aegonStepfather: "Aegon I Targaryen — вітчим Rhaenyra Targaryen",
  aegonStudent: "Aegon I Targaryen є учнем Rhaenyra Targaryen",
  alicentDistrusts: "Alicent Hightower не довіряє Rhaenyra Targaryen",
  alicentMentor: "Alicent Hightower є наставницею Rhaenyra Targaryen",
  alicentStepmother: "Alicent Hightower — мачуха Rhaenyra Targaryen",
  alicentStudent: "Alicent Hightower є ученицею Rhaenyra Targaryen",
  ancestorQuestion: "Хто є предком?",
  brotherAndSister: "Aegon I Targaryen і Rhaenyra Targaryen — брат і сестра",
  distrustsQuestion: "Хто не довіряє?",
  kinQuestion: "Хто кому ким доводиться?",
  mentorQuestion: "Хто є наставником?",
  nettlesMentor: "Nettles є наставником Rhaenyra Targaryen",
  nettlesStepParent: "Nettles — вітчим чи мачуха Rhaenyra Targaryen",
  rhaenyraAncestor: "Rhaenyra Targaryen є предком Aegon I Targaryen",
  rhaenyraDistrusts: "Rhaenyra Targaryen не довіряє Alicent Hightower",
  rhaenyraMentorOfAegon: "Rhaenyra Targaryen є наставницею Aegon I Targaryen",
  rhaenyraSuzerain: "Rhaenyra Targaryen — «Сюзерен» щодо Alicent Hightower",
  rhaenyraUnrequited: "Rhaenyra Targaryen кохає Alicent Hightower без взаємності",
  siblingsOfUnknownGender: "Nettles і Aegon I Targaryen — брати чи сестри",
  sisterAndBrother: "Rhaenyra Targaryen і Aegon I Targaryen — сестра і брат",
  sisters: "Rhaenyra Targaryen і Alicent Hightower — сестри",
  suzerainQuestion: "Хто з них — «Сюзерен»?",
  swornSisters: "Rhaenyra Targaryen і Alicent Hightower — «Присяжні сестри»",
} as const;

function RichSummaryProbe({ semantics }: { semantics: RelationshipCreateSemantics }) {
  const text = useRelationshipSemanticsText();
  return (
    <p>
      {text.richSummary(semantics, (chunks) => (
        <strong>{chunks}</strong>
      ))}
    </p>
  );
}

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
    { customName: "", text: TEXT.mentorQuestion, type: "mentor_of" },
    { customName: "", text: TEXT.kinQuestion, type: "biological_parent_of" },
    { customName: "", text: TEXT.kinQuestion, type: "step_child_of" },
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
        bookState: relationshipBookStateDefaults(null),
        confirmWarnings: false,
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
      change: { source: alicent, target: rhaenyra, type: "mentor_of" },
      name: "keeps the role wording for a mentor, who is not kin",
      orientation: "forward",
      text: TEXT.alicentMentor,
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

  it.each<{
    change: DraftChange;
    gender: string;
    orientation: CreateOrientation;
    text: string;
  }>([
    {
      change: { source: alicent, target: rhaenyra, type: "student_of" },
      gender: "female",
      orientation: "forward",
      text: TEXT.alicentStudent,
    },
    {
      change: { source: aegon, target: rhaenyra, type: "student_of" },
      gender: "male",
      orientation: "forward",
      text: TEXT.aegonStudent,
    },
    {
      change: { source: aegon, target: rhaenyra, type: "mentor_of" },
      gender: "male",
      orientation: "forward",
      text: TEXT.aegonMentor,
    },
    {
      change: { source: nettles, target: rhaenyra, type: "mentor_of" },
      gender: "unknown",
      orientation: "forward",
      text: TEXT.nettlesMentor,
    },
    {
      change: { source: aegon, target: rhaenyra, type: "mentor_of" },
      gender: "female",
      orientation: "reverse",
      text: TEXT.rhaenyraMentorOfAegon,
    },
  ])(
    "words the $orientation choice of a $gender source as «$text»",
    ({ change, orientation, text }) => {
      expect(semanticsText().summary(semanticsOf(change, orientation))).toBe(text);
    },
  );
});

describe("useRelationshipSemanticsText rich summary", () => {
  it.each<{
    change: DraftChange;
    emphasis: string[];
    orientation: CreateOrientation;
    text: string;
  }>([
    {
      change: { source: alicent, target: rhaenyra, type: "mentor_of" },
      emphasis: ["наставницею"],
      orientation: "forward",
      text: TEXT.alicentMentor,
    },
    {
      change: { source: alicent, target: rhaenyra, type: "step_parent_of" },
      emphasis: ["мачуха"],
      orientation: "forward",
      text: TEXT.alicentStepmother,
    },
    {
      change: { customType: "Сюзерен", source: rhaenyra, target: alicent, type: "custom" },
      emphasis: ["«Сюзерен»"],
      orientation: "forward",
      text: TEXT.rhaenyraSuzerain,
    },
    {
      change: { source: rhaenyra, target: alicent, type: "unrequited_love_for" },
      emphasis: ["кохає", "без взаємності"],
      orientation: "forward",
      text: TEXT.rhaenyraUnrequited,
    },
  ])(
    "reads «$text» with only its role words emphasised",
    ({ change, emphasis, orientation, text }) => {
      renderWithProviders(<RichSummaryProbe semantics={semanticsOf(change, orientation)} />);

      expect(screen.getByRole("paragraph").textContent).toBe(text);
      expect(screen.getAllByRole("strong").map((word) => word.textContent)).toEqual(emphasis);
    },
  );

  it("emphasises nothing in the rich summary of a sibling pair", () => {
    renderWithProviders(
      <RichSummaryProbe
        semantics={semanticsOf({ source: rhaenyra, target: alicent, type: "sibling_of" }, null)}
      />,
    );

    expect(screen.getByRole("paragraph").textContent).toBe(TEXT.sisters);
    expect(screen.queryByRole("strong")).not.toBeInTheDocument();
  });
});

describe("useRelationshipSemanticsText kin sides", () => {
  it.each<{ orientation: CreateOrientation; sides: RelationshipCreateKinSides }>([
    {
      orientation: "forward",
      sides: {
        source: { name: "Rhaenyra Targaryen", role: "мати" },
        target: { name: "Aegon I Targaryen", role: "син" },
      },
    },
    {
      orientation: "reverse",
      sides: {
        source: { name: "Aegon I Targaryen", role: "батько" },
        target: { name: "Rhaenyra Targaryen", role: "донька" },
      },
    },
  ])(
    "words both sides of a biological parent by gender when the $orientation option is chosen",
    ({ orientation, sides }) => {
      const semantics = semanticsOf(
        { source: rhaenyra, target: aegon, type: "biological_parent_of" },
        orientation,
      );

      expect(semanticsText().kinSides(semantics)).toEqual(sides);
    },
  );

  it("gives a mentor no kin sides", () => {
    expect(
      semanticsText().kinSides(
        semanticsOf({ source: alicent, target: rhaenyra, type: "mentor_of" }, "forward"),
      ),
    ).toBeNull();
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
