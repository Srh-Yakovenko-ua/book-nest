"use client";

import type { CharacterGraphNodeView, Nullable } from "@app/shared";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipRoleLabel } from "../../model/use-relationship-role-label";
import type { GraphNeighborRole } from "../../model/workspace/graph-neighbor-role";
import type {
  GraphPairSemantics,
  GraphPairTone,
} from "../../model/workspace/graph-person-semantics";

import {
  useRelationshipRoleLabel,
  useSpokenRelationshipRoles,
} from "../../model/use-relationship-role-label";
import { useGraphPairLabel } from "./use-graph-pair-label";

export type GraphNeighborChip = RelationshipRoleLabel & { tone: GraphPairTone };

export type GraphNeighborLabel = {
  chips: readonly GraphNeighborChip[];
  hint: Nullable<string>;
  spokenLabel: string;
};

export function useGraphNeighborLabel(): (item: {
  other: Pick<CharacterGraphNodeView, "gender">;
  roles: readonly GraphNeighborRole[];
  semantics: GraphPairSemantics;
}) => GraphNeighborLabel {
  const t = useTranslations("relationships.workspace.pair");
  const toRoleLabel = useRelationshipRoleLabel();
  const toSpokenRoles = useSpokenRelationshipRoles();
  const toPairLabel = useGraphPairLabel();

  function toChip({
    gender,
    role,
  }: {
    gender: CharacterGraphNodeView["gender"];
    role: GraphNeighborRole;
  }): GraphNeighborChip {
    switch (role.kind) {
      case "hidden":
        return { hint: null, label: t("masked"), tone: "masked" };
      case "label":
        return { hint: null, label: role.text, tone: role.category };
      case "targetSide":
        return { ...toRoleLabel({ kind: "targetSide", type: role.type }), tone: role.category };
      case "type":
        return { ...toRoleLabel({ gender, kind: "type", type: role.type }), tone: role.category };
      default:
        return assertNever(role);
    }
  }

  function toChips({
    other,
    roles,
    semantics,
  }: {
    other: Pick<CharacterGraphNodeView, "gender">;
    roles: readonly GraphNeighborRole[];
    semantics: GraphPairSemantics;
  }): GraphNeighborChip[] {
    if (roles.length === 0) {
      return [{ hint: null, label: toPairLabel(semantics), tone: semantics.tone }];
    }
    const chips = [
      ...roles.filter((role) => role.kind !== "hidden"),
      ...roles.filter((role) => role.kind === "hidden"),
    ].map((role) => toChip({ gender: other.gender, role }));
    return chips.filter(
      (chip, index) => chips.findIndex((first) => first.label === chip.label) === index,
    );
  }

  return (item) => {
    const chips = toChips(item);
    return {
      chips,
      hint: chips.find((chip) => chip.hint !== null)?.hint ?? null,
      spokenLabel: toSpokenRoles(chips),
    };
  };
}
