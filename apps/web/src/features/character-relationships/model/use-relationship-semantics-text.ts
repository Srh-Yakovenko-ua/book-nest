"use client";

import type { Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type {
  CreateOrientation,
  RelationshipCreateSemantics,
  RelationshipRoleChoiceInput,
  RelationshipRoleOption,
} from "./relationship-create-semantics";

import { toRelationshipRoleChoice } from "./relationship-create-semantics";
import { findRelationshipTypeOption } from "./relationship-type-options";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipSideRoles } from "./use-relationship-pair-sides";
import { useRelationshipTypeOptionText } from "./use-relationship-type-option-text";

export type RelationshipRoleChoiceView =
  | { kind: "roles"; options: RoleLinesOptions }
  | { kind: "sentences"; options: RoleSentenceOptions }
  | { kind: "statement"; option: RelationshipRoleLinesView };

export type RelationshipRoleLine = {
  name: string;
  role: Nullable<string>;
};

export type RelationshipRoleLinesView = {
  lines: readonly [RelationshipRoleLine, RelationshipRoleLine];
  orientation: CreateOrientation;
  text: string;
};

export type RelationshipRoleSentenceView = {
  orientation: CreateOrientation;
  text: string;
};

type RoleLinesOptions = readonly [RelationshipRoleLinesView, RelationshipRoleLinesView];

type RoleOptionSource = {
  input: RelationshipRoleChoiceInput;
  option: RelationshipRoleOption;
};

type RoleSentenceOptions = readonly [RelationshipRoleSentenceView, RelationshipRoleSentenceView];

export function useRelationshipSemanticsText() {
  const t = useTranslations("relationships");
  const labels = useRelationshipLabels();
  const optionText = useRelationshipTypeOptionText();
  const toSideRoles = useRelationshipSideRoles();

  function lineText({ name, role }: RelationshipRoleLine): string {
    if (role === null) return name;
    return t.markup("sideRole", { name, role, strong: (chunks) => chunks });
  }

  function toLinesView({ input, option }: RoleOptionSource): RelationshipRoleLinesView {
    const { participantA, participantB } = input;
    const [first, second] = toSideRoles({
      edge: option.edge,
      first: participantA,
      second: participantB,
    });
    const lines = [
      { name: participantA.name, role: first.role },
      { name: participantB.name, role: second.role },
    ] as const;
    return {
      lines,
      orientation: option.orientation,
      text: t("editor.orientation.rolesOption", {
        first: lineText(lines[0]),
        second: lineText(lines[1]),
      }),
    };
  }

  function toSentenceView({ input, option }: RoleOptionSource): RelationshipRoleSentenceView {
    const { participantA, participantB } = input;
    const [source, target] =
      option.edge.sourceId === participantA.id
        ? [participantA, participantB]
        : [participantB, participantA];
    const [sourceSide] = toSideRoles({ edge: option.edge, first: source, second: target });
    return {
      orientation: option.orientation,
      text: t("editor.preview.directed", {
        source: source.name,
        target: target.name,
        type: sourceSide.role ?? labels.type(input.type),
      }),
    };
  }

  function roleChoice(input: RelationshipRoleChoiceInput): RelationshipRoleChoiceView {
    const choice = toRelationshipRoleChoice(input);
    switch (choice.kind) {
      case "roles": {
        const [forward, reverse] = choice.options;
        return {
          kind: "roles",
          options: [
            toLinesView({ input, option: forward }),
            toLinesView({ input, option: reverse }),
          ],
        };
      }
      case "sentences": {
        const [forward, reverse] = choice.options;
        return {
          kind: "sentences",
          options: [
            toSentenceView({ input, option: forward }),
            toSentenceView({ input, option: reverse }),
          ],
        };
      }
      case "statement":
        return { kind: "statement", option: toLinesView({ input, option: choice.option }) };
      default:
        return assertNever(choice);
    }
  }

  function typeLabel(semantics: RelationshipCreateSemantics): string {
    if (semantics.customName !== null) return semantics.customName;
    const option = findRelationshipTypeOption(semantics.type);
    return option === null ? labels.type(semantics.type) : optionText.label(option);
  }

  function sentence(semantics: RelationshipCreateSemantics): string {
    const view = roleChoice(semantics);
    if (view.kind === "statement") return view.option.text;
    const [forward, reverse] = view.options;
    return semantics.orientation === reverse.orientation ? reverse.text : forward.text;
  }

  return { roleChoice, sentence, typeLabel };
}
