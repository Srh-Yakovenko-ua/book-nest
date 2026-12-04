"use client";

import type { CharacterGender, Nullable, RelationshipCategory } from "@app/shared";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type {
  RelationshipPairEdge,
  RelationshipPairPresentation,
  RelationshipPairSideRole,
} from "./relationship-pair-presentation";

import { toRelationshipKinGender } from "./relationship-kin-role";
import { toRelationshipKinship } from "./relationship-kinship";
import { toRelationshipPairPresentation } from "./relationship-pair-presentation";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipRoleLabel } from "./use-relationship-role-label";

export type RelationshipPairLabel = {
  category: Nullable<string>;
  roles: RelationshipPairRoleLabel[];
  title: string;
  tone: RelationshipPairTone;
};

export type RelationshipPairLabelInput = {
  edge: RelationshipPairEdge;
  first: RelationshipPairParticipant;
  second: RelationshipPairParticipant;
};

export type RelationshipPairParticipant = {
  gender?: Nullable<CharacterGender>;
  id: string;
};

export type RelationshipPairRoleLabel = {
  label: string;
  participantId: string;
};

export type RelationshipPairTone = "masked" | RelationshipCategory;

type VisiblePairPresentation = Exclude<RelationshipPairPresentation, { kind: "hidden" }>;

type VisiblePairText = Pick<RelationshipPairLabel, "roles" | "title">;

export function useRelationshipPairLabel(): (
  input: RelationshipPairLabelInput,
) => RelationshipPairLabel {
  const tConnection = useTranslations("relationships.workspace.connection");
  const tKinship = useTranslations("relationships.kinship");
  const tPair = useTranslations("relationships.pairTitles");
  const labels = useRelationshipLabels();
  const toRoleLabel = useRelationshipRoleLabel();

  function toCategoryLabel({
    category,
    type,
  }: {
    category: RelationshipCategory;
    type: RelationshipPairEdge["type"];
  }): string {
    const kinship = category === "family" ? toRelationshipKinship(type) : null;
    return kinship === null ? labels.category(category) : tKinship(kinship);
  }

  function toDirectedText({
    input,
    sides,
    title,
  }: {
    input: RelationshipPairLabelInput;
    sides: readonly RelationshipPairSideRole[];
    title: string;
  }): VisiblePairText {
    return {
      roles: sides.map(({ participantId, role }) => {
        const gender = participantId === input.first.id ? input.first.gender : input.second.gender;
        return {
          label: toRoleLabel(role.kind === "type" ? { ...role, gender } : role).label,
          participantId,
        };
      }),
      title,
    };
  }

  function toVisibleText({
    input,
    presentation,
  }: {
    input: RelationshipPairLabelInput;
    presentation: VisiblePairPresentation;
  }): VisiblePairText {
    const genders = {
      first: toRelationshipKinGender(input.first.gender),
      second: toRelationshipKinGender(input.second.gender),
    };
    switch (presentation.kind) {
      case "custom":
        return { roles: [], title: presentation.name ?? labels.type("custom") };
      case "directedOneWay":
        return toDirectedText({
          input,
          sides: presentation.roles,
          title: labels.type(presentation.type),
        });
      case "directedPair":
        return toDirectedText({
          input,
          sides: presentation.roles,
          title: tPair(presentation.titleType, genders),
        });
      case "symmetric":
        return { roles: [], title: tPair(presentation.type, genders) };
      default:
        return assertNever(presentation);
    }
  }

  return (input) => {
    const presentation = toRelationshipPairPresentation({
      edge: input.edge,
      firstId: input.first.id,
    });
    if (presentation.kind === "hidden") {
      return {
        category: null,
        roles: [],
        title: tConnection("hidden"),
        tone: "masked",
      };
    }
    return {
      ...toVisibleText({ input, presentation }),
      category: toCategoryLabel({ category: presentation.category, type: input.edge.type }),
      tone: presentation.category,
    };
  };
}
