"use client";

import type { CharacterGraphNodeView, FamilyTreeLineageKind } from "@app/shared";

import { useTranslations } from "next-intl";

import { assertNever } from "@/lib/assert-never";

import type { RelationshipRoleLabel } from "../../model/use-relationship-role-label";
import type { GraphNeighborRole } from "../../model/workspace/graph-neighbor-role";
import type { GraphPairTone } from "../../model/workspace/graph-person-semantics";
import type { TreePairStyle } from "../../model/workspace/graph-tree-pairs";
import type { TreeEdgeEntry } from "../../model/workspace/graph-tree-scene";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { toGraphNeighborRoleKey } from "../../model/workspace/graph-neighbor-role";
import { useGraphNeighborRoleLabel } from "./use-graph-neighbor-role-label";

const GENERATION_CAPTIONS: ReadonlyMap<
  number,
  | "children"
  | "grandchildren"
  | "grandparents"
  | "greatGrandchildren"
  | "greatGrandparents"
  | "parents"
  | "root"
> = new Map([
  [-3, "greatGrandparents"],
  [-2, "grandparents"],
  [-1, "parents"],
  [0, "root"],
  [1, "children"],
  [2, "grandchildren"],
  [3, "greatGrandchildren"],
] as const);

type GraphTreeRoleChip = RelationshipRoleLabel & { key: string; tone: GraphPairTone };

export function useGraphTreeLabels() {
  const t = useTranslations("relationships.workspace.tree");
  const labels = useRelationshipLabels();
  const toTypedRoleLabel = useGraphNeighborRoleLabel();

  function entry(value: TreeEdgeEntry): string {
    if (value.kind === "lineage") return t(`lineageKinds.${value.lineageKind}`);
    if (value.edge.type === null) return t("styles.distant");
    return labels.type(value.edge.type);
  }

  function roleChip({
    gender,
    role,
  }: {
    gender: CharacterGraphNodeView["gender"];
    role: GraphNeighborRole;
  }): GraphTreeRoleChip {
    const key = toGraphNeighborRoleKey(role);
    switch (role.kind) {
      case "diagnostic": {
        const resolved = toTypedRoleLabel({ gender, role });
        return {
          hint: resolved.hint,
          key,
          label: t("conflictRole", { label: resolved.label }),
          tone: role.category,
        };
      }
      case "hidden":
        return { hint: null, key, label: t("styles.distant"), tone: "masked" };
      case "visible":
        return { ...toTypedRoleLabel({ gender, role }), key, tone: role.category };
      default:
        return assertNever(role);
    }
  }

  function roleChips({
    gender,
    roles,
  }: {
    gender: CharacterGraphNodeView["gender"];
    roles: readonly GraphNeighborRole[];
  }): GraphTreeRoleChip[] {
    const chips = roles.map((role) => roleChip({ gender, role }));
    return chips.filter(
      (chip, index) => chips.findIndex((first) => first.key === chip.key) === index,
    );
  }

  function lineageShort(kind: FamilyTreeLineageKind): string {
    return t(`lineageShort.${kind}`);
  }

  function style(value: TreePairStyle): string {
    return t(`styles.${value}`);
  }

  function generation(value: number): string {
    return t("generation.label", { value: formatGeneration(value) });
  }

  function ordinalGeneration(value: number): string {
    return t("generation.ordinal", { value: value + 1 });
  }

  function generationCaption(value: number): string {
    const caption = GENERATION_CAPTIONS.get(value);
    return caption === undefined ? "" : t(`generation.captions.${caption}`);
  }

  return {
    entry,
    generation,
    generationCaption,
    lineageShort,
    ordinalGeneration,
    roleChips,
    style,
  };
}

function formatGeneration(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return "0";
}
