"use client";

import {
  type FamilyTreeLineageKind,
  getInverseRelationshipType,
  isCatalogRelationshipType,
  type RelationshipType,
} from "@app/shared";
import { useTranslations } from "next-intl";

import type { TreePairStyle } from "../../model/workspace/graph-tree-pairs";
import type { TreeEdgeEntry } from "../../model/workspace/graph-tree-scene";

import { useRelationshipLabels } from "../../model/use-relationship-labels";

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

export function useGraphTreeLabels() {
  const t = useTranslations("relationships.workspace.tree");
  const labels = useRelationshipLabels();

  function typeLabel(type: RelationshipType): string {
    return labels.type(type);
  }

  function entry(value: TreeEdgeEntry): string {
    if (value.kind === "lineage") return t(`lineageKinds.${value.lineageKind}`);
    if (value.edge.type === null) return t("styles.distant");
    return typeLabel(value.edge.type);
  }

  function role({ entry: value, perspectiveId }: { entry: TreeEdgeEntry; perspectiveId: string }) {
    if (value.kind === "lineage") {
      const otherIsParent = value.childId === perspectiveId;
      return typeLabel(LINEAGE_ROLE_TYPES[value.lineageKind][otherIsParent ? "parent" : "child"]);
    }
    const { source, type } = value.edge;
    if (type === null) return t("styles.distant");
    if (value.kind === "conflict") return t("conflictRole", { label: typeLabel(type) });
    if (source !== perspectiveId || !isCatalogRelationshipType(type)) return typeLabel(type);
    return typeLabel(getInverseRelationshipType(type) ?? type);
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
