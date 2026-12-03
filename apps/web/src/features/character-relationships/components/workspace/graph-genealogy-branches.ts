import type { Nullable } from "@app/shared";
import type { useTranslations } from "next-intl";

import type { GraphGenealogyPresentation } from "../../model/workspace/graph-workspace-presentation";
import type { GraphGenealogyHouseMark } from "./graph-tree-scene-context";

export type GraphGenealogyBranch = {
  id: string;
  kind: "family" | "house";
  label: string;
  memberIds: readonly string[];
  tone: Nullable<number>;
};

type WorkspaceTranslator = ReturnType<typeof useTranslations<"relationships.workspace">>;

export function toGenealogyBranches({
  genealogy,
  houseMarks,
  t,
}: {
  genealogy: GraphGenealogyPresentation;
  houseMarks: ReadonlyMap<string, GraphGenealogyHouseMark>;
  t: WorkspaceTranslator;
}): GraphGenealogyBranch[] {
  const { groups, nodes } = genealogy.scene;
  const shownIds = new Set(nodes.map((node) => node.id));
  const toShown = (memberIds: readonly string[]) => memberIds.filter((id) => shownIds.has(id));
  const houses = groups.houses.flatMap((house): GraphGenealogyBranch[] => {
    const mark = houseMarks.get(house.id);
    if (mark === undefined || house.memberIds.length === 0) return [];
    return [
      {
        id: house.id,
        kind: "house",
        label: mark.name,
        memberIds: toShown(house.memberIds),
        tone: mark.tone,
      },
    ];
  });
  const families =
    groups.families.length < 2
      ? []
      : groups.families.map((family): GraphGenealogyBranch => {
          const house = family.houseId === null ? undefined : houseMarks.get(family.houseId);
          return {
            id: family.id,
            kind: "family",
            label: t("genealogy.bar.family", { name: house?.name ?? family.titleName }),
            memberIds: toShown(family.memberIds),
            tone: house?.tone ?? null,
          };
        });
  return [...houses, ...families];
}

export function toGenealogyFamilyLabel({
  componentId,
  genealogy,
  houseMarks,
  nameOf,
  t,
}: {
  componentId: string;
  genealogy: GraphGenealogyPresentation;
  houseMarks: ReadonlyMap<string, GraphGenealogyHouseMark>;
  nameOf: (id: string) => string;
  t: WorkspaceTranslator;
}): string {
  const component = genealogy.scene.components.find((entry) => entry.id === componentId);
  if (component === undefined) return "";
  const house = component.houseId === null ? undefined : houseMarks.get(component.houseId);
  return house === undefined
    ? t("genealogy.family", { count: component.memberIds.length, name: nameOf(component.titleId) })
    : t("genealogy.familyHouse", { count: component.memberIds.length, name: house.name });
}

export function toGenealogyHiddenIds({
  genealogy,
  isVisible,
}: {
  genealogy: GraphGenealogyPresentation;
  isVisible: (id: string) => boolean;
}): ReadonlySet<string> {
  return new Set(genealogy.allNodes.flatMap((node) => (isVisible(node.id) ? [] : [node.id])));
}

export function toGenealogyHouseMarks(
  genealogy: GraphGenealogyPresentation,
): ReadonlyMap<string, GraphGenealogyHouseMark> {
  const ranked = [...genealogy.scene.houses].sort(
    (left, right) => right.size - left.size || left.id.localeCompare(right.id),
  );
  return new Map(
    ranked.flatMap((house, index) =>
      house.name === null ? [] : [[house.id, { name: house.name, tone: index }] as const],
    ),
  );
}
