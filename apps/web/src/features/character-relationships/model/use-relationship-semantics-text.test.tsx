import type { RelationshipType } from "@app/shared";
import type { ReactNode } from "react";

import { renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";

import messages from "@/messages/uk.json";

import type {
  CreateOrientation,
  RelationshipCreateSemantics,
  RelationshipRoleChoiceInput,
} from "./relationship-create-semantics";
import type { RelationshipParticipant } from "./relationship-form-schema";

import {
  toCreateRelationshipRequest,
  toRelationshipCreateSemantics,
} from "./relationship-create-semantics";
import { relationshipBookStateDefaults } from "./relationship-form-input";
import { RELATIONSHIP_FIXTURE } from "./relationships.fixtures";
import { useRelationshipSemanticsText } from "./use-relationship-semantics-text";

const STEP_FAMILY = {
  alicent: {
    avatarUrl: null,
    gender: "female",
    id: "b2b2b2b2-0000-4000-8000-000000000012",
    name: "Alicent Hightower",
  },
  rhaenyra: {
    avatarUrl: null,
    gender: "female",
    id: "a1a1a1a1-0000-4000-8000-000000000011",
    name: "Rhaenyra Targaryen",
  },
} as const satisfies Record<string, RelationshipParticipant>;

const { alicent, rhaenyra } = STEP_FAMILY;

const TEXT = {
  alicentDistrusts: "Alicent Hightower — «не довіряє» щодо Rhaenyra Targaryen",
  alicentStepmother: "Rhaenyra Targaryen — падчерка, Alicent Hightower — мачуха",
  friends: "Rhaenyra Targaryen — друг, Alicent Hightower — друг",
  rhaenyraDistrusts: "Rhaenyra Targaryen — «не довіряє» щодо Alicent Hightower",
  rhaenyraStepmother: "Rhaenyra Targaryen — мачуха, Alicent Hightower — падчерка",
  stepPair: "Вітчим чи мачуха ↔ Пасинок чи падчерка",
} as const;

function orientationOfRoleOption(text: string): CreateOrientation {
  const view = semanticsText().roleChoice(roleChoiceInput());
  const option =
    view.kind === "roles" ? view.options.find((candidate) => candidate.text === text) : undefined;
  if (option === undefined) throw new Error(`No role option reads ${text}`);
  return option.orientation;
}

function roleChoiceInput(
  change: Partial<RelationshipRoleChoiceInput> = {},
): RelationshipRoleChoiceInput {
  return {
    customName: null,
    directionality: "directed",
    participantA: rhaenyra,
    participantB: alicent,
    type: "step_parent_of",
    ...change,
  };
}

function semanticsText() {
  const { result } = renderHook(() => useRelationshipSemanticsText(), { wrapper });
  return result.current;
}

function stepSemantics(orientation: CreateOrientation): RelationshipCreateSemantics {
  const semantics = toRelationshipCreateSemantics({
    draft: {
      bookId: RELATIONSHIP_FIXTURE.book.id,
      customType: "",
      directionality: "directed",
      source: rhaenyra,
      target: alicent,
      type: "step_parent_of",
    },
    orientation,
  });
  if (semantics === null) throw new Error("The step draft is incomplete");
  return semantics;
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="uk" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}

describe("useRelationshipSemanticsText roleChoice", () => {
  it("offers the step pair as two options that differ only in who is the stepmother", () => {
    expect(semanticsText().roleChoice(roleChoiceInput())).toMatchObject({
      kind: "roles",
      options: expect.arrayContaining([
        expect.objectContaining({ text: TEXT.rhaenyraStepmother }),
        expect.objectContaining({ text: TEXT.alicentStepmother }),
      ]),
    });
  });

  it("keeps Rhaenyra first and Alicent second in both role options", () => {
    const sameOrder = { lines: [{ name: rhaenyra.name }, { name: alicent.name }] };

    expect(semanticsText().roleChoice(roleChoiceInput())).toMatchObject({
      options: [sameOrder, sameOrder],
    });
  });

  it("offers a one-way type as two full sentences with swapped names", () => {
    expect(semanticsText().roleChoice(roleChoiceInput({ type: "distrusts" }))).toMatchObject({
      kind: "sentences",
      options: expect.arrayContaining([
        expect.objectContaining({ text: TEXT.rhaenyraDistrusts }),
        expect.objectContaining({ text: TEXT.alicentDistrusts }),
      ]),
    });
  });

  it("offers a symmetric type as one statement that keeps Rhaenyra first", () => {
    const view = semanticsText().roleChoice(
      roleChoiceInput({ directionality: "symmetric", type: "sibling_of" }),
    );

    expect(view).toMatchObject({
      kind: "statement",
      option: { lines: [{ name: rhaenyra.name }, { name: alicent.name }] },
    });
    expect(view).not.toHaveProperty("options");
  });
});

describe("useRelationshipSemanticsText saved edge", () => {
  it.each<{ source: RelationshipParticipant; target: RelationshipParticipant; text: string }>([
    { source: alicent, target: rhaenyra, text: TEXT.alicentStepmother },
    { source: rhaenyra, target: alicent, text: TEXT.rhaenyraStepmother },
  ])("saves «$text» from stepmother to stepdaughter", ({ source, target, text }) => {
    const request = toCreateRelationshipRequest({
      allowFamilyCycle: false,
      bookState: relationshipBookStateDefaults(null),
      semantics: stepSemantics(orientationOfRoleOption(text)),
    });

    expect(request).toMatchObject({
      sourceCharacterId: source.id,
      targetCharacterId: target.id,
      type: "step_parent_of",
    });
  });

  it.each<{ orientation: CreateOrientation; text: string }>([
    { orientation: "forward", text: TEXT.rhaenyraStepmother },
    { orientation: "reverse", text: TEXT.alicentStepmother },
  ])("describes the $orientation step draft as «$text»", ({ orientation, text }) => {
    expect(semanticsText().sentence(stepSemantics(orientation))).toBe(text);
  });
});

describe("useRelationshipSemanticsText typeLabel", () => {
  it.each<{ label: string; type: RelationshipType }>([
    { label: TEXT.stepPair, type: "step_parent_of" },
    { label: TEXT.stepPair, type: "step_child_of" },
    { label: "Брат чи сестра", type: "sibling_of" },
  ])("names a $type draft $label", ({ label, type }) => {
    expect(semanticsText().typeLabel({ ...stepSemantics("forward"), type })).toBe(label);
  });

  it("names a custom draft by its custom name", () => {
    const semantics: RelationshipCreateSemantics = {
      ...stepSemantics("forward"),
      category: "custom",
      customName: "Сюзерен",
      type: "custom",
    };

    expect(semanticsText().typeLabel(semantics)).toBe("Сюзерен");
  });
});

describe("useRelationshipSemanticsText symmetric sentence", () => {
  it.each<CreateOrientation>(["forward", "reverse"])(
    "describes a %s friend draft with the one statement its role choice shows",
    (orientation) => {
      const semantics: RelationshipCreateSemantics = {
        ...stepSemantics(orientation),
        category: "social",
        directionality: "symmetric",
        type: "friend_of",
      };
      const text = semanticsText();

      expect(text.roleChoice(semantics)).toMatchObject({
        kind: "statement",
        option: { text: TEXT.friends },
      });
      expect(text.sentence(semantics)).toBe(TEXT.friends);
    },
  );
});
