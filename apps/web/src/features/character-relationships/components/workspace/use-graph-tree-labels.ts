"use client";

import {
  type CharacterGraphNodeView,
  type FamilyTreeLineageKind,
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type Nullable,
  type RelationshipType,
} from "@app/shared";
import { useTranslations } from "next-intl";

import type { RelationshipRoleLabel } from "../../model/use-relationship-role-label";
import type { GraphPairTone } from "../../model/workspace/graph-person-semantics";
import type { TreePairStyle } from "../../model/workspace/graph-tree-pairs";
import type { TreeEdgeEntry } from "../../model/workspace/graph-tree-scene";

import { useRelationshipLabels } from "../../model/use-relationship-labels";
import { useRelationshipRoleLabel } from "../../model/use-relationship-role-label";
import { toGraphNeighborManualLabel } from "../../model/workspace/graph-neighbor-role";

const LINEAGE_ROLE_TYPES = {
  adoptive: { child: "adoptive_child_of", parent: "adoptive_parent_of" },
  biological: { child: "biological_child_of", parent: "biological_parent_of" },
  step: { child: "step_child_of", parent: "step_parent_of" },
} as const satisfies Record<
  FamilyTreeLineageKind,
  { child: RelationshipType; parent: RelationshipType }
>;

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

type GraphTreeRoleChip = RelationshipRoleLabel & { tone: GraphPairTone };

type TreeRoleInput = {
  entry: TreeEdgeEntry;
  gender: CharacterGraphNodeView["gender"];
  perspectiveId: string;
};

export function useGraphTreeLabels() {
  const t = useTranslations("relationships.workspace.tree");
  const labels = useRelationshipLabels();
  const toRoleLabel = useRelationshipRoleLabel();

  function entry(value: TreeEdgeEntry): string {
    if (value.kind === "lineage") return t(`lineageKinds.${value.lineageKind}`);
    if (value.edge.type === null) return t("styles.distant");
    return labels.type(value.edge.type);
  }

  function otherRoleType({
    entry: value,
    perspectiveId,
  }: {
    entry: TreeEdgeEntry;
    perspectiveId: string;
  }): Nullable<RelationshipType> {
    if (value.kind === "lineage") {
      const otherIsParent = value.childId === perspectiveId;
      return LINEAGE_ROLE_TYPES[value.lineageKind][otherIsParent ? "parent" : "child"];
    }
    const { source, type } = value.edge;
    if (type === null || source !== perspectiveId || !isCatalogRelationshipType(type)) return type;
    return getInverseRelationshipType(type) ?? type;
  }

  function otherRole({
    entry: value,
    gender,
    perspectiveId,
  }: TreeRoleInput): RelationshipRoleLabel {
    const manualLabel = toGraphNeighborManualLabel({ edge: value.edge, selectedId: perspectiveId });
    if (manualLabel !== null) return { hint: null, label: manualLabel };
    const type = otherRoleType({ entry: value, perspectiveId });
    if (type === null) return { hint: null, label: t("styles.distant") };
    return toRoleLabel({ gender, type });
  }

  function role(input: TreeRoleInput): GraphTreeRoleChip {
    const resolved = otherRole(input);
    const tone = toTreeRoleTone(input.entry);
    if (input.entry.kind !== "conflict") return { ...resolved, tone };
    return { hint: resolved.hint, label: t("conflictRole", { label: resolved.label }), tone };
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
    role,
    style,
  };
}

function formatGeneration(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return "0";
}

function toTreeRoleTone(entry: TreeEdgeEntry): GraphPairTone {
  if (entry.kind === "lineage") return "family";
  return entry.edge.category ?? "masked";
}
