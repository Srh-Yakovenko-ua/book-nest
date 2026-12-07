"use client";

import type { RelationshipType } from "@app/shared";
import type { Messages } from "next-intl";

import { useLocale, useTranslations } from "next-intl";

import type { RelationshipCreateEdge } from "./relationship-create-semantics";

import { toEffectiveCreateEndpoints } from "./relationship-create-semantics";
import { toRelationshipKinGender } from "./relationship-kin-role";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipPairLabel } from "./use-relationship-pair-label";

type RelationshipRoleCopyType = keyof Messages["relationships"]["editor"]["role"]["types"];

type RelationshipRoleQuestionInput = {
  customName: string;
  type: RelationshipType;
};

const RELATIONSHIP_ROLE_COPY_TYPES = {
  adoptive_parent_of: true,
  ancestor_of: true,
  betrayed: true,
  biological_parent_of: true,
  clone_of: true,
  commander_of: true,
  creator_of: true,
  distrusts: true,
  employer_of: true,
  guardian_of: true,
  healer_of: true,
  hunts: true,
  leader_of: true,
  master_of: true,
  mentor_of: true,
  opposes: true,
  possesses: true,
  protector_of: true,
  reincarnation_of: true,
  romantic_interest_of: true,
  rules_over: true,
  step_parent_of: true,
  student_of: true,
  summoner_of: true,
  trusted_by: true,
  unrequited_love_for: true,
} as const satisfies Record<RelationshipRoleCopyType, true>;

export function useRelationshipSemanticsText() {
  const t = useTranslations("relationships.editor.role");
  const locale = useLocale();
  const labels = useRelationshipLabels();
  const toPairLabel = useRelationshipPairLabel();

  function question({ customName, type }: RelationshipRoleQuestionInput): string {
    if (isRelationshipRoleCopyType(type)) return t(`types.${type}.question`);
    const name = type === "custom" && customName !== "" ? customName : labels.type(type);
    return t("customQuestion", { type: name });
  }

  function directedSummary(edge: RelationshipCreateEdge): string {
    const { source, target } = toEffectiveCreateEndpoints(edge);
    const names = { source: source.name, target: target.name };
    if (isRelationshipRoleCopyType(edge.type)) {
      return t(`types.${edge.type}.summary`, {
        ...names,
        gender: toRelationshipKinGender(source.gender),
      });
    }
    return t("customSummary", { ...names, type: edge.customName ?? labels.type(edge.type) });
  }

  function pairSummary(edge: RelationshipCreateEdge): string {
    const { participantA: first, participantB: second } = edge;
    const names = { first: first.name, second: second.name };
    if (edge.customName !== null)
      return t("customPairSummary", { ...names, type: edge.customName });
    const { title } = toPairLabel({
      edge: {
        category: edge.category,
        customType: null,
        directionality: edge.directionality,
        sourceId: first.id,
        targetId: second.id,
        type: edge.type,
        typeHidden: false,
      },
      first,
      second,
    });
    return t("pairSummary", { ...names, title: title.toLocaleLowerCase(locale) });
  }

  function summary(edge: RelationshipCreateEdge): string {
    return edge.directionality === "symmetric" ? pairSummary(edge) : directedSummary(edge);
  }

  return { question, summary };
}

function isRelationshipRoleCopyType(type: RelationshipType): type is RelationshipRoleCopyType {
  return Object.hasOwn(RELATIONSHIP_ROLE_COPY_TYPES, type);
}
