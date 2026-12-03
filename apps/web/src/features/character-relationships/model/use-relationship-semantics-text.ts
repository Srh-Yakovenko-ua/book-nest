"use client";

import type { Nullable, RelationshipType } from "@app/shared";

import { collapseSpaces, isCatalogRelationshipType } from "@app/shared";
import { useTranslations } from "next-intl";

import type { RelationshipCreateSemantics } from "./relationship-create-semantics";
import type { RelationshipParticipant } from "./relationship-form-schema";

import { toEffectiveCreateEndpoints } from "./relationship-create-semantics";
import { toTargetSideRole } from "./relationship-side-role";
import { useRelationshipLabels } from "./use-relationship-labels";
import { useRelationshipRoleLabel } from "./use-relationship-role-label";

export type RelationshipEndpointRoles = {
  source: string;
  target: Nullable<string>;
};

export function useRelationshipSemanticsText() {
  const t = useTranslations("relationships.editor.preview");
  const labels = useRelationshipLabels();
  const toRoleLabel = useRelationshipRoleLabel();

  function typeLabel(semantics: RelationshipCreateSemantics): string {
    return semantics.customName ?? labels.type(semantics.type);
  }

  function endpointRoles({
    customName,
    source,
    target,
    type,
  }: {
    customName: string;
    source: RelationshipParticipant;
    target: RelationshipParticipant;
    type: RelationshipType;
  }): RelationshipEndpointRoles {
    if (!isCatalogRelationshipType(type)) {
      const name = collapseSpaces(customName);
      return { source: name === "" ? labels.type(type) : name, target: null };
    }
    const targetRole = toTargetSideRole(type);
    return {
      source: toRoleLabel({ gender: source.gender, kind: "type", type }).label,
      target: toRoleLabel(
        targetRole.kind === "type" ? { ...targetRole, gender: target.gender } : targetRole,
      ).label,
    };
  }

  function sentence(semantics: RelationshipCreateSemantics): string {
    if (semantics.directionality === "symmetric") {
      return t("symmetric", {
        first: semantics.participantA.name,
        second: semantics.participantB.name,
      });
    }
    const { source, target } = toEffectiveCreateEndpoints(semantics);
    const roles = endpointRoles({
      customName: semantics.customName ?? "",
      source,
      target,
      type: semantics.type,
    });
    return t("directed", { source: source.name, target: target.name, type: roles.source });
  }

  return { endpointRoles, sentence, typeLabel };
}
