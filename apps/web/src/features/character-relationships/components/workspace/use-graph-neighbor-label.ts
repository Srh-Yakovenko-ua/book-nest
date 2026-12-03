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

import { useSpokenRelationshipRoles } from "../../model/use-relationship-role-label";
import { toGraphNeighborRoleKey } from "../../model/workspace/graph-neighbor-role";
import { useGraphNeighborRoleLabel } from "./use-graph-neighbor-role-label";
import { useGraphPairLabel } from "./use-graph-pair-label";

export type GraphNeighborChip = RelationshipRoleLabel & { key: string; tone: GraphPairTone };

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
  const toTypedRoleLabel = useGraphNeighborRoleLabel();
  const toSpokenRoles = useSpokenRelationshipRoles();
  const toPairLabel = useGraphPairLabel();

  function toChip({
    gender,
    role,
  }: {
    gender: CharacterGraphNodeView["gender"];
    role: GraphNeighborRole;
  }): GraphNeighborChip {
    const key = toGraphNeighborRoleKey(role);
    switch (role.kind) {
      case "diagnostic":
      case "visible":
        return { ...toTypedRoleLabel({ gender, role }), key, tone: role.category };
      case "hidden":
        return { hint: null, key, label: t("masked"), tone: "masked" };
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
      return [{ hint: null, key: "pair", label: toPairLabel(semantics), tone: semantics.tone }];
    }
    const chips = [
      ...roles.filter((role) => role.kind !== "hidden"),
      ...roles.filter((role) => role.kind === "hidden"),
    ].map((role) => toChip({ gender: other.gender, role }));
    return chips.filter(
      (chip, index) => chips.findIndex((first) => first.key === chip.key) === index,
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
