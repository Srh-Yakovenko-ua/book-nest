"use client";

import type { Nullable, RelationshipType } from "@app/shared";
import type { Messages } from "next-intl";
import type { ReactNode } from "react";

import { useLocale, useTranslations } from "next-intl";

import type { RelationshipCreateEdge } from "./relationship-create-semantics";

import { toEffectiveCreateEndpoints } from "./relationship-create-semantics";
import { toRelationshipKinGender, toRelationshipKinRole } from "./relationship-kin-role";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipPairLabel } from "./use-relationship-pair-label";
import { useRelationshipSideRoles } from "./use-relationship-pair-sides";

export type RelationshipCreateKinSides = {
  source: RelationshipCreateKinSide;
  target: RelationshipCreateKinSide;
};

type RelationshipCreateKinSide = {
  name: string;
  role: string;
};

type RelationshipRoleCopyType = keyof Messages["relationships"]["editor"]["role"]["types"];

type RelationshipRoleQuestionInput = {
  customName: string;
  type: RelationshipType;
};

type RelationshipSummaryEmphasis = (chunks: ReactNode) => ReactNode;

type RelationshipSummaryMessage = {
  key:
    | "customPairSummary"
    | "customSummary"
    | "kinSummary"
    | "pairSummary"
    | `types.${RelationshipRoleCopyType}.summary`;
  values: Record<string, string>;
};

const RELATIONSHIP_ROLE_COPY_TYPES = {
  ancestor_of: true,
  betrayed: true,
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
  const toSideRoles = useRelationshipSideRoles();

  function question({ customName, type }: RelationshipRoleQuestionInput): string {
    if (toRelationshipKinRole(type) !== null) return t("kinQuestion");
    if (isRelationshipRoleCopyType(type)) return t(`types.${type}.question`);
    const name = type === "custom" && customName !== "" ? customName : labels.type(type);
    return t("customQuestion", { type: name });
  }

  function kinSides(edge: RelationshipCreateEdge): Nullable<RelationshipCreateKinSides> {
    if (edge.directionality !== "directed" || toRelationshipKinRole(edge.type) === null) {
      return null;
    }
    const { source, target } = toEffectiveCreateEndpoints(edge);
    const [sourceSide, targetSide] = toSideRoles({
      edge: {
        category: edge.category,
        customType: edge.customName,
        directionality: edge.directionality,
        sourceId: source.id,
        sourceLabel: null,
        targetId: target.id,
        targetLabel: null,
        type: edge.type,
        typeHidden: false,
      },
      first: source,
      second: target,
    });
    if (sourceSide.role === null || targetSide.role === null) return null;
    return {
      source: { name: source.name, role: sourceSide.role },
      target: { name: target.name, role: targetSide.role },
    };
  }

  function toDirectedSummaryMessage(edge: RelationshipCreateEdge): RelationshipSummaryMessage {
    const sides = kinSides(edge);
    if (sides !== null) {
      return {
        key: "kinSummary",
        values: { role: sides.source.role, source: sides.source.name, target: sides.target.name },
      };
    }
    const { source, target } = toEffectiveCreateEndpoints(edge);
    const names = { source: source.name, target: target.name };
    if (isRelationshipRoleCopyType(edge.type)) {
      return {
        key: `types.${edge.type}.summary`,
        values: { ...names, gender: toRelationshipKinGender(source.gender) },
      };
    }
    return {
      key: "customSummary",
      values: { ...names, type: edge.customName ?? labels.type(edge.type) },
    };
  }

  function toPairSummaryMessage(edge: RelationshipCreateEdge): RelationshipSummaryMessage {
    const { participantA: first, participantB: second } = edge;
    const names = { first: first.name, second: second.name };
    if (edge.customName !== null) {
      return { key: "customPairSummary", values: { ...names, type: edge.customName } };
    }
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
    return { key: "pairSummary", values: { ...names, title: title.toLocaleLowerCase(locale) } };
  }

  function toSummaryMessage(edge: RelationshipCreateEdge): RelationshipSummaryMessage {
    return edge.directionality === "symmetric"
      ? toPairSummaryMessage(edge)
      : toDirectedSummaryMessage(edge);
  }

  function summary(edge: RelationshipCreateEdge): string {
    const { key, values } = toSummaryMessage(edge);
    return t.markup(key, { ...values, strong: (chunks: string) => chunks });
  }

  function richSummary(
    edge: RelationshipCreateEdge,
    strong: RelationshipSummaryEmphasis,
  ): ReactNode {
    const { key, values } = toSummaryMessage(edge);
    return t.rich(key, { ...values, strong });
  }

  return { kinSides, question, richSummary, summary };
}

function isRelationshipRoleCopyType(type: RelationshipType): type is RelationshipRoleCopyType {
  return Object.hasOwn(RELATIONSHIP_ROLE_COPY_TYPES, type);
}
